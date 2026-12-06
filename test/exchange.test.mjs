import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'

test('the migration isolates organizer accounts and gives guests only their assigned wishlist', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
  `)
  await db.exec(await readFile(new URL('../supabase/migrations/20261205213717_exchange_bootstrap.sql', import.meta.url), 'utf8'))

  const organizerA = randomUUID()
  const organizerB = randomUUID()
  await db.query('insert into auth.users values ($1), ($2)', [organizerA, organizerB])

  async function query(sql, ...params) {
    return (await db.query(sql, params)).rows
  }

  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(query('select * from santa_box.assignments'), /permission denied/)
    await assert.rejects(query('select * from public.santa_wishlist($1)', randomUUID()), /permission denied/)
    await assert.rejects(query('select * from public.santa_dashboard($1)', organizerA), /permission denied/)
    await assert.rejects(query("select * from public.santa_claim('test', null, null, true)"), /permission denied/)
  }

  await db.exec('set role service_role')
  await query("select public.santa_create($1, 'North Pole')", organizerA)
  await query("select public.santa_create($1, 'Other exchange')", organizerB)
  const [exchange] = await query('select * from public.santa_dashboard($1)', organizerA)
  const [other] = await query('select * from public.santa_dashboard($1)', organizerB)
  assert.equal(exchange.name, 'North Pole')
  assert.equal(other.name, 'Other exchange')
  assert.notEqual(exchange.id, other.id)
  assert.deepEqual(await query('select public.santa_draw($1, $2) as result', organizerB, exchange.id), [{ result: 'missing' }])
  assert.deepEqual(await query('select public.santa_draw($1, $2) as result', organizerA, exchange.id), [{ result: 'too_few' }])
  assert.deepEqual(await query('select * from public.santa_invite($1)', exchange.invite), [{ name: 'North Pole', is_open: true }])
  const [{ token: alice }] = await query("select public.santa_join($1, 'Alice', 'Gloves', '+12025550123') as token", exchange.invite)
  const [{ token: bob }] = await query("select public.santa_join($1, 'Bob', 'Socks', null) as token", exchange.invite)
  assert.deepEqual(await query('select * from public.santa_wishlist($1)', alice), [
    { exchange_name: 'North Pole', recipient_name: null, wishlist: null },
  ])
  assert.deepEqual(await query('select public.santa_draw($1, $2) as result', organizerA, exchange.id), [{ result: 'ok' }])
  assert.deepEqual(await query('select public.santa_draw($1, $2) as result', organizerA, exchange.id), [{ result: 'drawn' }])
  assert.deepEqual(await query("select public.santa_join($1, 'Late guest', '', null) as token", exchange.invite), [{ token: null }])
  assert.deepEqual(await query('select * from public.santa_wishlist($1)', exchange.invite), [])
  assert.deepEqual(await query('select * from public.santa_wishlist($1)', alice), [
    { exchange_name: 'North Pole', recipient_name: 'Bob', wishlist: 'Socks' },
  ])
  assert.deepEqual(await query('select * from public.santa_wishlist($1)', bob), [
    { exchange_name: 'North Pole', recipient_name: 'Alice', wishlist: 'Gloves' },
  ])

  assert.deepEqual(await query("select * from public.santa_claim('dialpad', null, '+12025550124', false)"), [])
  const [delivery] = await query("select * from public.santa_claim('dialpad', $1, '+12025550123', false)", exchange.id)
  assert.equal(delivery.private_token, alice)
  assert.equal(delivery.phone, '+12025550123')
  assert.deepEqual(await query("select * from public.santa_claim('dialpad', $1, null, false)", exchange.id), [])

  // A provider receipt can arrive before the message ID is saved. Older receipts cannot overwrite it.
  await query("select public.santa_dialpad_receipt('9223372036854775807', 'delivered', 123)")
  await query("select public.santa_finish($1, 'accepted', '9223372036854775807')", delivery.giver_id)
  await query("select public.santa_dialpad_receipt('9223372036854775807', 'failed', 122)")
  const [dashboard] = await query('select * from public.santa_dashboard($1)', organizerA)
  assert.deepEqual(Object.keys(dashboard).sort(), ['delivery', 'drawn_at', 'id', 'invite', 'name', 'participants'])
  assert.deepEqual(dashboard.delivery, { delivered: 1 })
  assert.deepEqual((await query('select * from public.santa_dashboard($1)', organizerB))[0].delivery, {})
})

test('email draws preserve earlier private links and queue only Gift Givers with email', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
  `)
  for (const migration of ['20261205213717_exchange_bootstrap.sql', '20261206043400_assignment_email.sql']) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), 'utf8'))
    if (migration.includes('bootstrap')) {
      await db.exec(`
        insert into auth.users values ('00000000-0000-0000-0000-000000000001');
        select public.santa_create('00000000-0000-0000-0000-000000000001', 'New exchange');
        select public.santa_join(invite, 'Alice', 'Gloves', '+12025550123') from santa_box.exchanges;
      `)
    }
  }

  async function query(sql, ...params) {
    return (await db.query(sql, params)).rows
  }

  await db.exec('set role anon')
  await assert.rejects(query('select * from public.santa_claim_email(null, null)'), /permission denied/)
  await assert.rejects(query("select public.santa_join_email(null, 'Name', '', 'person@example.com')"), /permission denied/)
  await db.exec('set role service_role')
  const owner = '00000000-0000-0000-0000-000000000001'
  const [exchange] = await query('select * from public.santa_dashboard($1)', owner)
  const [{ private_token: alice }] = await query('select private_token from santa_box.participants')
  const [{ token: bob }] = await query("select public.santa_join_email($1, 'Bob', 'Socks', 'Bob@example.com') as token", exchange.invite)
  await assert.rejects(query("select public.santa_join_email($1, 'Other', '', 'bob@example.com')", exchange.invite), /duplicate key/)
  for (const outcome of ['ok', 'drawn']) {
    assert.deepEqual(await query('select public.santa_draw($1, $2) as result', owner, exchange.id), [{ result: outcome }])
  }
  assert.deepEqual(await query('select recipient_name, wishlist from public.santa_wishlist($1)', alice), [
    { recipient_name: 'Bob', wishlist: 'Socks' },
  ])
  await assert.rejects(query("select * from public.santa_claim('test', null, null, true)"), /permission denied/)
  assert.deepEqual(await query("select * from public.santa_claim_email($1, 'other@example.com')", exchange.id), [])
  const [delivery] = await query("select * from public.santa_claim_email($1, 'bob@example.com')", exchange.id)
  assert.equal(delivery.email, 'bob@example.com')
  assert.equal(delivery.private_token, bob)
  assert.deepEqual(await query('select * from public.santa_claim_email(null, null)'), [])
  await query("select public.santa_finish_email($1, 'accepted', 'resend-test-id')", delivery.giver_id)
  const [dashboard] = await query('select * from public.santa_dashboard($1)', owner)
  assert.deepEqual(dashboard.delivery, { accepted: 1 })
  assert.deepEqual(Object.keys(dashboard).sort(), ['delivery', 'drawn_at', 'id', 'invite', 'name', 'participants'])
})
