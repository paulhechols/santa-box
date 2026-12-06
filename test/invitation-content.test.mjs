import assert from 'node:assert/strict'
import test from 'node:test'
import { invitationContent } from '../lib/invitation-content.ts'

const link = 'https://santabox.io/join/123'
const footer = 'Santa Box sent this invitation on behalf of your gift exchange organizer'

test('invitation email uses the account name in both formats and escapes HTML', () => {
  const result = invitationContent(link, { full_name: '  Jane &  <Doe> ', name: 'Other name' })
  assert.ok(result.text.endsWith(`${footer}, Jane & <Doe>.`))
  assert.ok(result.html.endsWith(`<p>${footer}, Jane &amp; &lt;Doe&gt;.</p>`))
  assert.ok(result.text.includes(link))
  assert.ok(result.html.includes(`href="${link}"`))
  assert.ok(invitationContent(link, { full_name: ' ', name: 'Jane Doe' }).text.endsWith(`${footer}, Jane Doe.`))
})

test('invitation email omits the comma and name when the account has no name', () => {
  const result = invitationContent(link, { full_name: ' ', email: 'private@example.com' })
  assert.ok(result.text.endsWith(`${footer}.`))
  assert.ok(result.html.endsWith(`<p>${footer}.</p>`))
  assert.doesNotMatch(result.text + result.html, /private@example\.com/)
})
