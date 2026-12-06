import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'

test('owners can email open invitations, rename and delete their exchanges without exposing guest data', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
  `)
  for (const file of ['20261205213717_exchange_bootstrap.sql', '20261206043400_assignment_email.sql', '20261206174000_organizer_tools.sql', '20261206180500_rename_exchange.sql']) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'))
  }

  const owner = randomUUID()
  const other = randomUUID()
  async function query(sql, ...values) {
    return (await db.query(sql, values)).rows
  }
  await query('insert into auth.users values ($1), ($2)', owner, other)
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(query("select public.santa_rename_exchange($1,$2,'New name')", owner, owner), /permission denied/)
    await assert.rejects(query('select public.santa_delete_exchange($1,$2)', owner, owner), /permission denied/)
    await assert.rejects(query("select * from public.santa_reserve_invite_email($1,$2,'a@example.com')", owner, owner), /permission denied/)
  }

  await db.exec('set role service_role')
  await query("select public.santa_create($1, 'Winter Exchange')", owner)
  const [exchange] = await query('select * from public.santa_dashboard($1)', owner)
  const rename = async (id, name) =>
    (await query('select public.santa_rename_exchange($1,$2,$3) as renamed', id, exchange.id, name))[0].renamed
  assert.equal(await rename(other, 'Not owner'), false)
  assert.equal(await rename(owner, '   '), false)
  assert.equal(await rename(owner, 'x'.repeat(101)), false)
  assert.equal(await rename(owner, '  Winter Party  '), true)
  assert.equal((await query('select * from public.santa_invite($1)', exchange.invite))[0].name, 'Winter Party')

  const reserve = (id, email = 'friend@example.com') =>
    query('select * from public.santa_reserve_invite_email($1,$2,$3)', id, exchange.id, email)
  assert.equal((await reserve(other))[0].status, 'closed')
  const [reservation] = await reserve(owner)
  assert.equal(reservation.status, 'ok')
  assert.equal(reservation.invite_token, exchange.invite)
  await query('select public.santa_release_invite_email($1,$2)', other, reservation.reservation)
  assert.equal((await reserve(owner))[0].status, 'duplicate')
  await query('select public.santa_release_invite_email($1,$2)', owner, reservation.reservation)
  assert.equal((await reserve(owner))[0].status, 'ok')
  for (let index = 0; index < 18; index++) {
    assert.equal((await reserve(owner, `test${index}@example.com`))[0].status, 'ok')
  }
  assert.equal((await reserve(owner, 'over-limit@example.com'))[0].status, 'limited')

  const [{ token }] = await query("select public.santa_join_email($1, 'A', 'Gloves', 'a@example.com') as token", exchange.invite)
  await query("select public.santa_join_email($1, 'B', 'Socks', 'b@example.com')", exchange.invite)
  assert.deepEqual(await query('select public.santa_draw($1,$2) as result', owner, exchange.id), [{ result: 'ok' }])
  assert.equal((await reserve(owner, 'after-draw@example.com'))[0].status, 'closed')
  assert.deepEqual(await query('select public.santa_delete_exchange($1,$2) as deleted', other, exchange.id), [{ deleted: false }])
  assert.equal(await rename(owner, 'Drawn exchange'), true)
  const [assignment] = await query('select * from public.santa_wishlist($1)', token)
  assert.equal(assignment.wishlist, 'Socks')
  assert.equal(assignment.exchange_name, 'Drawn exchange')
  assert.deepEqual(await query('select public.santa_delete_exchange($1,$2) as deleted', owner, exchange.id), [{ deleted: true }])
  assert.deepEqual(await query('select * from public.santa_invite($1)', exchange.invite), [])
  assert.deepEqual(await query('select * from public.santa_wishlist($1)', token), [])
  assert.deepEqual(await query('select * from public.santa_claim_email(null, null)'), [])
  assert.deepEqual(await query('select * from santa_box.invite_email_reservations'), [])
  assert.deepEqual(await query('select public.santa_delete_exchange($1,$2) as deleted', owner, exchange.id), [{ deleted: false }])
})
