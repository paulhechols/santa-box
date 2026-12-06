import assert from 'node:assert/strict'
import test from 'node:test'
import { feedbackSource, readFeedback, sendFeedbackEmail } from '../lib/feedback.ts'

function form(values) {
  const fields = new FormData()
  for (const [key, value] of Object.entries(values)) fields.set(key, value)
  return fields
}

test('validates feedback and strips private route segments', () => {
  const values = { feedback_type: 'Website bug', message: 'Wishlist links are hard to open.' }
  assert.equal(feedbackSource('/wishlist/private-token?secret=value'), '/wishlist')
  assert.equal(feedbackSource('/join/invite-token'), '/join')
  assert.equal(feedbackSource('/auth/confirm?token_hash=secret'), '/auth')
  assert.equal(feedbackSource('https://example.com'), '/feedback')
  assert.deepEqual(readFeedback(form({ ...values, source: '/' })).feedback,
    { type: 'Website bug', name: '', email: '', message: values.message, source: '/' })
  assert.ok(readFeedback(form({ ...values, company: 'Filled trap' })).error)
  assert.ok(readFeedback(form({ ...values, email: 'invalid' })).error)
  assert.ok(readFeedback(form({ ...values, message: 'Too short' })).error)
  assert.ok(readFeedback(form({ ...values, message: 'a'.repeat(5001) })).error)
})

test('sends feedback to the configured inbox and replies to the optional visitor address', async () => {
  const { feedback } = readFeedback(form({
    feedback_type: 'Feature idea', name: 'Sam', email: 'sam@example.com',
    message: 'I would love more wishlist features.', source: '/wishlist/private-token',
  }))
  const accepted = await sendFeedbackEmail(feedback, { apiKey: 'test', from: 'from@example.com', to: 'inbox@example.com' },
    'Browser', async (url, options) => {
      assert.equal(url, 'https://api.resend.com/emails')
      const body = JSON.parse(options.body)
      assert.deepEqual(body.to, ['inbox@example.com'])
      assert.equal(body.reply_to, 'sam@example.com')
      assert.equal(body.subject, '[Santa Box Feedback] Feature idea')
      assert.match(body.text, /Submitted from: \/wishlist\n/)
      assert.doesNotMatch(body.text, /private-token/)
      return new Response(null, { status: 200 })
    })
  assert.equal(accepted, true)
  assert.equal(await sendFeedbackEmail(feedback, { apiKey: 'test', from: 'from@example.com', to: 'inbox@example.com' },
    '', async () => new Response(null, { status: 503 })), false)
})
