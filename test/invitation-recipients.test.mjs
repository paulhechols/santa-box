import assert from 'node:assert/strict'
import test from 'node:test'
import { parseInvitationRecipients } from '../lib/email-address.ts'

test('invitation recipients support one address per line and deduplicate normalized addresses', () => {
  assert.deepEqual(parseInvitationRecipients(' Alex@example.com\r\n\r\n JAMIE@example.com\nalex@example.com '), {
    recipients: ['alex@example.com', 'jamie@example.com'],
  })
})

test('invalid or excessive invitation input is rejected before reservations', () => {
  assert.match(parseInvitationRecipients('alex@example.com\njamie.example.com').error, /Check jamie\.example\.com/)
  assert.match(parseInvitationRecipients('\n ').error, /at least one/)
  const list = Array.from({ length: 21 }, (_, n) => `a${n}@example.com`).join('\n')
  assert.match(parseInvitationRecipients(list).error, /up to 20/)
})
