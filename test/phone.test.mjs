import assert from 'node:assert/strict'
import test from 'node:test'
import { isPhone, normalizeGuestPhone } from '../lib/phone.ts'

test('normalizes guest phone formats before saving SMS opt-in', () => {
  for (const input of ['2025550123', '(202) 555-0123', '1-202-555-0123', '+1 202.555.0123']) {
    assert.equal(normalizeGuestPhone(input), '+12025550123')
  }
  assert.equal(normalizeGuestPhone('+44 7700 900123'), '+447700900123')
  assert.equal(normalizeGuestPhone('+447700900123'), '+447700900123')
  for (const input of ['', '202555012', '2025550123 ext 4', '447700900123']) {
    assert.equal(normalizeGuestPhone(input), null)
  }
  assert.equal(isPhone('2025550123'), false)
})
