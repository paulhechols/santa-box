import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeExchangeDate, normalizeExchangeTime } from '../lib/exchange-schedule.ts'

test('exchange dates expand typed short years and reject nonexistent dates', () => {
  assert.equal(normalizeExchangeDate('12/10/26'), '2026-12-10')
  assert.equal(normalizeExchangeDate('2/29/28'), '2028-02-29')
  assert.equal(normalizeExchangeDate('2026-12-10'), '2026-12-10')
  assert.equal(normalizeExchangeDate('2/29/26'), null)
  assert.equal(normalizeExchangeDate('12/10/0026'), null)
})

test('exchange time accepts minutes and AM/PM with correct noon and midnight handling', () => {
  assert.equal(normalizeExchangeTime('7:35 pm'), '19:35')
  assert.equal(normalizeExchangeTime('12 PM'), '12:00')
  assert.equal(normalizeExchangeTime('12:00 AM'), '00:00')
  assert.equal(normalizeExchangeTime('09:45'), '09:45')
  assert.equal(normalizeExchangeTime('7:35:28 PM'), null)
})
