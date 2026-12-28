import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { exchangeDetailsText } from '../lib/exchange-details.ts'

test('gift exchange improvements preserve links and respect draw and email boundaries', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    insert into auth.users values
      ('00000000-0000-4000-8000-000000000001','owner@example.com'),
      ('00000000-0000-4000-8000-000000000002','other@example.com');
  `)
  const migrationDir = new URL('../supabase/migrations/', import.meta.url)
  let legacy
  for (const file of (await readdir(migrationDir)).filter((name) => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, migrationDir), 'utf8'))
    if (file === '20261206180500_rename_exchange.sql') {
      const oldOwner = '00000000-0000-4000-8000-000000000001'
      await db.query("select public.santa_create($1,'Existing exchange')", [oldOwner])
      const [old] = (await db.query('select * from public.santa_dashboard($1)', [oldOwner])).rows
      const [{ token }] = (await db.query("select public.santa_join_email($1,'Legacy Alex','Old gift','legacy-a@example.com') token", [old.invite])).rows
      await db.query("select public.santa_join_email($1,'Legacy Linda','Old book','legacy-l@example.com')", [old.invite])
      await db.query('select public.santa_draw($1,$2)', [oldOwner, old.id])
      legacy = { ...old, token }
    }

  }

  const owner = '00000000-0000-4000-8000-000000000001'
  const stranger = '00000000-0000-4000-8000-000000000002'
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  const val = async (sql, args) => (await query(sql, args))[0].result
  const dashboard = async (id = owner) => query('select * from public.santa_dashboard($1)', [id])
  const create = async (name) => {
    const id = await val('select public.santa_create_with_id($1,$2) result', [owner, name])
    const exchange = (await dashboard()).find((e) => e.id === id)
    assert.equal(exchange?.name, name)
    return exchange
  }
  const join = (e, name, email, partner = null, others = []) => val(
    "select public.santa_join_with_exclusions($1,$2,'Old ideas',$3,$4,$5::text[]) result", [e.invite, name, email, partner, others],
  )
  const review = (e, id = owner) => val('select public.santa_review_exclusions($1,$2) result', [id, e.id])
  const draw = (e) => val('select public.santa_draw($1,$2) result', [owner, e.id])
  const wishlist = async (token) => (await query('select * from public.santa_wishlist($1)', [token]))[0]
  const reserve = async (exchange, email) => {
    const [row] = await query('select * from public.santa_reserve_invite_email($1,$2,$3)', [owner, exchange.id, email])
    assert.equal(row.status, 'ok')
    assert.equal(await val('select public.santa_accept_invitation($1,$2) result', [owner, row.reservation]), true)
  }
  await db.exec('set role authenticated')
  await assert.rejects(create('Forbidden exchange'), /permission denied/)
  await db.exec('set role service_role')
  assert.equal((await wishlist(legacy.token)).recipient_name, 'Legacy Linda')
  assert.equal((await query('select * from public.santa_invite($1)', [legacy.invite]))[0].is_open, false)
  assert.equal(exchangeDetailsText(await val('select public.santa_exchange_details(null,$1) result', [legacy.token])), '')

  const createConfigured = (name, ...settings) => val(
    'select public.santa_create_configured_exchange($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) result',
    [owner, name, ...settings],
  )
  const nameOnly = await createConfigured('Name only', null, null, null, null, null, null, false, null)
  const full = await createConfigured('Full setup', 10000, '2026-12-24', '18:00', 'America/Chicago', 'Home', 'Bring a gift', true, '2026-12-20')
  assert.deepEqual(await val('select public.santa_exchange_settings($1,$2) result', [owner, nameOnly]), {
    name: 'Name only', daily_digest: false, reminder_on: null, drawn_at: null,
  })
  const savedSetup = await val('select public.santa_exchange_settings($1,$2) result', [owner, full])
  assert.deepEqual(savedSetup, { name: 'Full setup', budget_cents: 10000, event_date: '2026-12-24', event_time: '18:00:00',
    time_zone: 'America/Chicago', location: 'Home', notes: 'Bring a gift', daily_digest: true, reminder_on: '2026-12-20', drawn_at: null })
  await assert.rejects(createConfigured('Incomplete setup', null, null, null, 'Invalid/Zone', null, null, true, null), /Invalid gift exchange settings/)
  assert(!(await dashboard()).some(card => card.name === 'Incomplete setup'))
  const central = await createConfigured('Central default', null, null, null, null, null, null, true, null)
  assert.equal((await val('select public.santa_exchange_settings($1,$2) result', [owner, central])).time_zone, 'America/Chicago')
  await val('select public.santa_save_email_preferences($1,$2,false,null) result', [owner, central])
  const local = await createConfigured('Local family exchange', null, '2026-12-24', '18:00', null, null, null, false, null)
  const localSetup = await val('select public.santa_exchange_settings($1,$2) result', [owner, local])
  assert.equal(localSetup.event_time, '18:00:00')
  assert.equal(localSetup.time_zone, undefined)
  assert.match(exchangeDetailsText(localSetup), /at 6:00 PM/)
  const saveTimeWithoutZone = (id) => val(
    "select public.santa_save_details($1,$2,'Local family exchange',null,'2026-12-24','19:30',null,null,null) result", [owner, id],
  )
  assert.equal(await saveTimeWithoutZone(local), true)
  assert.equal((await val('select public.santa_exchange_settings($1,$2) result', [owner, local])).event_time, '19:30:00')
  assert.equal(await saveTimeWithoutZone(full), false)
  assert.equal(await val('select public.santa_save_email_preferences($1,$2,$3,$4) result', [stranger, local, true, null]), false)
  assert.equal(await val('select public.santa_save_email_preferences($1,$2,$3,$4) result', [owner, local, false, '2026-12-20']), true)
  assert.equal((await val('select public.santa_exchange_settings($1,$2) result', [owner, local])).time_zone, 'America/Chicago')
  await val('select public.santa_save_email_preferences($1,$2,false,null) result', [owner, local])
  assert.equal(await val("select public.santa_save_details($1,$2,'Local family exchange',null,'2026-12-24','19:30','America/Los_Angeles',null,null) result", [owner, local]), true)
  assert.equal(await val('select public.santa_save_email_preferences($1,$2,true,null) result', [owner, local]), true)
  assert.equal((await val('select public.santa_exchange_settings($1,$2) result', [owner, local])).time_zone, 'America/Los_Angeles')
  await val('select public.santa_save_email_preferences($1,$2,false,null) result', [owner, local])
  const cards = (who, id, onlyEmail = null) => query('select * from public.santa_organizer_cards($1,$2,$3)', [who, onlyEmail, id])
  assert.deepEqual(await cards(stranger, full), [])
  assert.equal((await cards(owner, full))[0].details.budget_cents, 10000)

  const exchange = await create('Winter Family Exchange')
  const sameName = await create('Winter Family Exchange')
  assert.notEqual(sameName.id, exchange.id)
  assert.equal((await dashboard(stranger)).length, 0)
  assert.equal(exchangeDetailsText(await val('select public.santa_exchange_details($1) result', [exchange.invite])), '')
  assert.equal(await val("select public.santa_save_details($1,$2,'Saved',$3,'2026-12-24','18:00','America/Chicago','https://example.com/meeting','Bring a gift') result", [stranger, exchange.id, 10000]), false)
  assert.equal(await val("select public.santa_save_details($1,$2,'Winter Family Exchange',$3,'2026-12-24','18:00','America/Chicago','https://example.com/meeting','Bring a gift') result", [owner, exchange.id, 10000]), true)
  const details = await val('select public.santa_exchange_details($1) result', [exchange.invite])
  assert.match(exchangeDetailsText(details), /\$100 per person/)
  assert.match(exchangeDetailsText(details), /December 24, 2026/)
  assert.equal(await review(exchange, stranger), null)

  const alex = await join(exchange, 'Alex', 'alex@example.com', 'Linda', ['Aunt Pat', 'Liz', 'Morgan Lee'])
  const liz = await join(exchange, 'Elizabeth', 'liz@example.com')
  await join(exchange, 'Morgan Lee', 'morgan@example.com')
  const kim = await join(exchange, 'Kim', 'kim@example.com')
  assert.equal(await draw(exchange), 'unresolved')
  const linda = await join(exchange, 'Linda Johnson', 'linda1@example.com')
  let state = await review(exchange)
  assert.equal(state.requests.find((x) => x.name === 'Linda').candidates.length, 1)
  await join(exchange, 'Linda Rivera', 'linda2@example.com')
  state = await review(exchange)
  assert.equal(state.requests.find((x) => x.name === 'Linda').candidates.length, 2)
  assert.equal(state.requests.find((x) => x.name === 'Liz').candidates.length, 0)
  assert.equal(state.requests.find((x) => x.name === 'Aunt Pat').candidates.length, 0)
  assert.equal(Number((await cards(owner, exchange.id))[0].exclusions_to_review), 3)
  assert.equal(await draw(exchange), 'unresolved')

  for (const [requested, target] of [['Linda', 'Linda Johnson'], ['Liz', 'Elizabeth'], ['Aunt Pat', null]]) {
    const request = state.requests.find((x) => x.name === requested)
    const id = state.roster.find((x) => x.name === target)?.id ?? null
    assert.equal(await val('select public.santa_resolve_exclusion($1,$2,$3,$4,$5) result',
      [owner, exchange.id, request.id, id, target === null]), true)
  }
  const kimId = state.roster.find((x) => x.name === 'Kim').id
  const elizabethId = state.roster.find((x) => x.name === 'Elizabeth').id
  assert.equal(await val('select public.santa_add_organizer_exclusion($1,$2,$3,$4,false) result', [owner, exchange.id, kimId, elizabethId]), true)
  assert.equal(await draw(exchange), 'ok')
  assert.equal(await draw(exchange), 'drawn')
  assert.equal(Number((await cards(owner, exchange.id))[0].exclusions_to_review), 0)
  assert.notEqual((await wishlist(alex)).recipient_name, 'Linda Johnson')
  assert.notEqual((await wishlist(alex)).recipient_name, 'Elizabeth')
  assert.notEqual((await wishlist(alex)).recipient_name, 'Morgan Lee')
  assert.notEqual((await wishlist(linda)).recipient_name, 'Alex')
  assert.notEqual((await wishlist(kim)).recipient_name, 'Elizabeth')
  assert.equal(await val('select public.santa_guest_exclusions($1) result', [alex]), null)
  assert.equal(await val("select public.santa_save_guest_exclusions($1,'Liz','{}') result", [alex]), false)

  const assignments = await query('select giver_id, recipient_id from santa_box.assignments where exchange_id=$1 order by giver_id', [exchange.id])
  const receiver = (await wishlist(alex)).recipient_name
  const [receiverRow] = await query('select private_token from santa_box.participants where exchange_id=$1 and name=$2', [exchange.id, receiver])
  assert.equal(await val("select public.santa_edit_wishlist($1,'Edited after the draw') result", [receiverRow.private_token]), true)
  assert.equal((await wishlist(alex)).wishlist, 'Edited after the draw')
  assert.equal((await query('select * from public.santa_own_wishlist($1)', [alex]))[0].wishlist, 'Old ideas')
  assert.equal(await val("select public.santa_edit_wishlist(gen_random_uuid(),'Wrong token') result"), false)
  assert.equal(await val("select public.santa_edit_wishlist($1,repeat('x',2001)) result", [liz]), false)

  for (let i = 0; i < assignments.length; i++) {
    const [email] = await query('select * from public.santa_claim_assignment_email($1,null)', [exchange.id])
    assert.equal(email.send_version, 0)
    await query("select public.santa_finish_assignment_email($1,0,'accepted',null)", [email.giver_id])
  }
  assert.equal(await val('select public.santa_request_assignment_resend($1,$2,$3) result', [stranger, exchange.id, 'alex@example.com']), -1)
  assert.equal(await val('select public.santa_request_assignment_resend($1,$2,$3) result', [owner, exchange.id, 'alex@example.com']), 1)
  const [resent] = await query('select * from public.santa_claim_assignment_email($1,$2)', [exchange.id, 'alex@example.com'])
  assert.equal(resent.email, 'alex@example.com')
  assert.equal(resent.private_token, alex)
  assert.equal(resent.send_version, 1)
  assert.equal(resent.recipient_id, undefined)
  const [publicCounts] = (await dashboard()).filter(({ id }) => id === exchange.id)
  assert.equal(Object.values(publicCounts.delivery).reduce((a,b) => a+b), assignments.length)
  assert.doesNotMatch(JSON.stringify(publicCounts), /alex@example|private_token|recipient_id/)
  assert.deepEqual(await query('select giver_id, recipient_id from santa_box.assignments where exchange_id=$1 order by giver_id', [exchange.id]), assignments)
  assert.equal(await val('select public.santa_request_assignment_resend($1,$2,$3) result', [owner, exchange.id, 'alex@example.com']), -2)

  const blocked = await create('Impossible assignment')
  await join(blocked, 'Alex', 'a@example.com', 'Linda')
  await join(blocked, 'Linda Johnson', 'l@example.com')
  assert.equal(await draw(blocked), 'impossible')
  assert.equal((await query('select * from public.santa_invite($1)', [blocked.invite]))[0].is_open, true)
  assert.equal((await query('select giver_id from santa_box.assignments where exchange_id=$1', [blocked.id])).length, 0)

  const open = await create('Open reminders')
  await query("select public.santa_save_details($1,$2,'Open reminders',null,null,null,'UTC',null,null)", [owner, open.id])
  await query("select public.santa_save_email_preferences($1,$2,true,current_date-1)", [owner, open.id])
  await reserve(open, 'first@example.com')
  await reserve(open, 'second@example.com')
  await join(open, 'First', 'first@example.com')
  assert.equal(Number((await cards(owner, open.id))[0].pending_invites), 1)
  assert.equal(Number((await cards(owner, open.id))[0].eligible_reminders), 1)
  assert.equal(Number((await cards(owner, open.id, 'other@example.com'))[0].eligible_reminders), 0)
  assert.equal(await val('select public.santa_queue_reminders($1,$2,null) result', [owner, open.id]), 1)
  assert.equal(Number((await cards(owner, open.id))[0].eligible_reminders), 0)
  assert.equal(await val('select public.santa_queue_reminders($1,$2,null) result', [owner, open.id]), 0)
  const [reminder] = await query('select * from public.santa_claim_update($1,null)', [open.id])
  assert.equal(reminder.email, 'second@example.com')
  assert.equal(reminder.kind, 'reminder')
  assert.equal(reminder.pending.length, 0)
  await join(open, 'Second', 'second@example.com')
  assert.equal(await val('select public.santa_recheck_update($1) result', [reminder.id]), false)
  await query("select public.santa_finish_update($1,'cancelled')", [reminder.id])
  await reserve(open, 'third@example.com')
  const localZone = await val("select name result from pg_timezone_names where (now() at time zone name)::time < time '09:00' limit 1")
  assert.ok(localZone)
  await query("select public.santa_save_details($1,$2,'Open reminders',null,null,null,$3,null,null)", [owner, open.id, localZone])
  await query("update santa_box.exchanges set digest_started_at = now() - interval '2 days' where id=$1", [open.id])
  await query('select public.santa_queue_due_updates(null)')
  await query('select public.santa_queue_due_updates(null)')
  const [digest] = await query('select * from public.santa_claim_update($1,$2)', [open.id, 'owner@example.com'])
  assert.equal(digest.kind, 'digest')
  assert.deepEqual(digest.joined, ['First', 'Second'])
  assert.deepEqual(digest.pending, ['third@example.com'])
  assert.equal((await query('select * from public.santa_claim_update($1,$2)', [open.id, 'owner@example.com'])).length, 0)

  const [scheduled] = await query('select * from public.santa_claim_update($1,$2)', [open.id, 'third@example.com'])
  assert.equal(scheduled.email, 'third@example.com')
  assert.equal(await draw(open), 'ok')
  assert.equal(await val('select public.santa_recheck_update($1) result', [scheduled.id]), false)
  assert.equal((await query('select * from public.santa_claim_update($1,null)', [open.id])).length, 0)

  const notificationExchange = await create('Wishlist notifications')
  const editor = await join(notificationExchange, 'Editor', 'editor@example.com')
  const giver = await join(notificationExchange, 'Giver', 'giver@example.com')
  const edit = (value) => val('select public.santa_edit_wishlist($1,$2) result', [editor, value])
  const due = () => val("select due_at result from santa_box.wishlist_update_emails q join santa_box.participants p on p.id = q.recipient_id where p.private_token = $1", [editor])
  const makeDue = () => query("update santa_box.wishlist_update_emails set due_at = now() - interval '1 second'")
  const claim = (email = 'giver@example.com') => query('select * from public.santa_claim_wishlist_email($1)', [email])
  const finish = (id, state) => query('select public.santa_finish_wishlist_email($1,$2)', [id, state])
  assert.equal(await edit('Before draw'), true)
  assert.equal((await query('select 1 from santa_box.wishlist_update_emails q join santa_box.participants p on p.id = q.recipient_id where p.private_token = $1', [editor])).length, 0)
  assert.equal(await draw(notificationExchange), 'ok')
  assert.equal(await edit('Before draw'), true)
  assert.equal(await edit('New gift'), true)
  const firstDue = await due()
  assert.ok(firstDue.getTime() - Date.now() > 14 * 60_000)
  await makeDue()
  await edit('New gift\n')
  assert.ok((await due()).getTime() <= Date.now())
  await edit('New gift\nAnother idea')
  assert.ok((await due()).getTime() - Date.now() > 14 * 60_000)
  assert.deepEqual(await claim(), [])
  await edit('Before draw')
  assert.equal(await due(), null)
  await edit('New gift')
  await makeDue()
  assert.deepEqual(await claim('editor@example.com'), [])
  const [pendingEmail] = await claim()
  assert.equal(pendingEmail.email, 'giver@example.com')
  assert.equal(pendingEmail.private_token, giver)
  assert.deepEqual(await claim(), [])
  await edit('Newer gift')
  assert.equal(await val('select public.santa_recheck_wishlist_email($1) result', [pendingEmail.id]), false)
  await finish(pendingEmail.id, 'cancelled')
  assert.deepEqual(await claim(), [])
  await makeDue()
  const [latestEmail] = await claim()
  assert.equal(await val('select public.santa_recheck_wishlist_email($1) result', [latestEmail.id]), true)
  await finish(latestEmail.id, 'accepted')
  assert.equal(await due(), null)
  assert.deepEqual(await claim(), [])

  const localDate = "(now() at time zone 'America/Chicago')::date"
  const ending = await create('Expiring notifications')
  await query(`update santa_box.exchanges set event_date = ${localDate} + 1, time_zone = 'America/Chicago',
    daily_digest = true, digest_started_at = now() - interval '2 days', reminder_on = ${localDate} - 1 where id=$1`, [ending.id])
  await reserve(ending, 'pending-cutoff@example.com')
  await query('select public.santa_queue_due_updates(null)')
  const [expiringReminder] = await query('select * from public.santa_claim_update($1,$2)', [ending.id, 'pending-cutoff@example.com'])
  assert.equal(await val('select public.santa_recheck_update($1) result', [expiringReminder.id]), true)
  await query(`update santa_box.exchanges set event_date = ${localDate} where id=$1`, [ending.id])
  assert.equal(await val('select public.santa_recheck_update($1) result', [expiringReminder.id]), false)
  const ended = await create('Ended before scheduled emails')
  await query(`update santa_box.exchanges set event_date = ${localDate}, time_zone = 'America/Chicago',
    daily_digest = true, digest_started_at = now() - interval '2 days', reminder_on = ${localDate} - 1 where id=$1`, [ended.id])
  await reserve(ended, 'ended-cutoff@example.com')
  await query('select public.santa_queue_due_updates(null)')
  assert.deepEqual(await query('select id from santa_box.exchange_email_jobs where exchange_id=$1', [ended.id]), [])

  await edit('Queued before the exchange date')
  await makeDue()
  const [expiringWishlistEmail] = await claim()
  await query(`update santa_box.exchanges set event_date = ${localDate} where id=$1`, [notificationExchange.id])
  assert.equal(await val('select public.santa_recheck_wishlist_email($1) result', [expiringWishlistEmail.id]), false)
  await finish(expiringWishlistEmail.id, 'cancelled')
  assert.deepEqual(await claim(), [])
  const cutoffDue = await due()
  assert.equal(await edit('Changed on the exchange date'), true)
  assert.deepEqual(await due(), cutoffDue)

  const secondRecoveryExchange = await create('Another exchange for recovery')
  const secondEditor = await join(secondRecoveryExchange, 'Editor', 'editor@example.com')
  const recovery = (email) => query('select * from public.santa_request_guest_recovery($1)', [email])
  const redeem = (token) => val('select public.santa_redeem_guest_recovery($1) result', [token])
  assert.deepEqual(await recovery('missing@example.com'), [])
  const links = await recovery('editor@example.com')
  assert.equal(links.length, 2)
  assert.deepEqual(await recovery('editor@example.com'), [])
  const firstLink = links.find(({ exchange_name }) => exchange_name === notificationExchange.name)
  const secondLink = links.find(({ exchange_name }) => exchange_name === secondRecoveryExchange.name)
  assert.notEqual(firstLink.recovery_token, editor)
  assert.equal(await redeem(firstLink.recovery_token), editor)
  assert.equal(await redeem(firstLink.recovery_token), null)
  assert.equal(await redeem(secondLink.recovery_token), secondEditor)

  await db.exec('set role authenticated')
  await assert.rejects(claim(), /permission denied/)
  await assert.rejects(recovery('editor@example.com'), /permission denied/)
  await assert.rejects(redeem(firstLink.recovery_token), /permission denied/)
  await assert.rejects(query("select public.santa_edit_wishlist($1,'No direct RPC')", [alex]), /permission denied/)
  await assert.rejects(query('select public.santa_review_exclusions($1,$2)', [owner, exchange.id]), /permission denied/)
})
