'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { feedbackTypes } from '@/lib/feedback'
import { submitFeedback } from './actions'

export function FeedbackForm({ source }: { source: string }) {
  const [result, action, pending] = useActionState(submitFeedback, { status: 'idle' })
  const [type, setType] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const success = useRef<HTMLElement>(null)

  useEffect(() => {
    if (result.status === 'success') success.current?.focus()
  }, [result.status])

  if (result.status === 'success') return (
    <section className="panel feedback-panel" ref={success} tabIndex={-1} role="status">
      <span className="badge">Message sent</span>
      <h2>Thanks for helping improve Santa Box</h2>
      <p>If you left an email address and a reply would help, we’ll follow up.</p>
    </section>
  )

  return (
    <form className="panel feedback-panel" action={action}>
      <input type="hidden" name="source" value={source} />
      <label>What kind of feedback?
        <select name="feedback_type" required value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">Choose one</option>
          {feedbackTypes.map((choice) => <option key={choice}>{choice}</option>)}
        </select>
      </label>
      <label>Name (optional)
        <input name="name" autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>Email address (optional)
        <input name="email" type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label>Message
        <textarea name="message" rows={5} minLength={10} maxLength={5000} aria-describedby="feedback-note" required
          value={message} onChange={(event) => setMessage(event.target.value)} />
      </label>
      <div hidden aria-hidden="true"><label>Company<input name="company" tabIndex={-1} autoComplete="off" /></label></div>
      <small id="feedback-note">Please leave out passwords and payment details.</small>
      <button disabled={pending}>{pending ? 'Sending…' : 'Send feedback'}</button>
      <div aria-live="polite">
        {pending ? <p>Sending your feedback…</p> : result.status === 'error' &&
          <p className="notice notice-error" role="status">{result.message}</p>}
      </div>
    </form>
  )
}
