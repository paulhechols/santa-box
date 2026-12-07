'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useTransition } from 'react'
import type { FormEvent } from 'react'
import { emailInvitations, type InvitationResult } from '@/app/actions'
import { maxInvitationInput } from '@/lib/email-address'

function submittedMessage(count: number) {
  return `${count} invitation email${count === 1 ? '' : 's'} submitted.`
}

export function InvitationEmailDialog({ exchangeId, exchangeName }: { exchangeId: string; exchangeName: string }) {
  const router = useRouter()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [recipients, setRecipients] = useState('')
  const [result, setResult] = useState<InvitationResult | null>(null)
  const [submitted, setSubmitted] = useState(0)
  const [pending, startTransition] = useTransition()

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      try {
        const next = await emailInvitations(exchangeId, form)
        setResult(next)
        if (next.error) return
        setSubmitted(next.submitted)
        if (next.submitted) router.refresh()
        if (!next.issues.length) {
          setRecipients('')
          dialog.current?.close()
        } else {
          setRecipients(next.issues.filter((issue) => issue.retry).map((issue) => issue.recipient).join('\n'))
        }
      } catch {
        setResult({ submitted: 0, issues: [], error: 'The request could not be confirmed. Check with recipients before trying again.' })
      }
    })
  }

  return (
    <>
      <button ref={trigger} type="button" className="secondary invitation-email-trigger"
        onClick={() => dialog.current?.showModal()}>Email invitation</button>
      {submitted > 0 && <p className="notice notice-success invitation-submitted" role="status">
        <img src="/brand/invitations-submitted.svg" width={18} height={18} alt="" />
        {submittedMessage(submitted)}
      </p>}
      <dialog ref={dialog} className="exchange-dialog invitation-email-dialog"
        aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
        onCancel={(event) => { if (pending) event.preventDefault() }}
        onClose={() => trigger.current?.focus()}>
        <div>
          <h2 id={`${id}-title`}>Email invitation</h2>
          <p id={`${id}-description`}>Send the invitation for {exchangeName} through Santa Box.</p>
        </div>
        <form onSubmit={send}>
          <div className="field-group">
            <label htmlFor={`${id}-recipients`}>Gift Giver email addresses</label>
            <textarea id={`${id}-recipients`} name="recipients" rows={3} maxLength={maxInvitationInput}
              placeholder={'alex@example.com\njamie@example.com'} autoCapitalize="none" autoComplete="off"
              spellCheck={false} required disabled={pending} value={recipients}
              aria-describedby={`${id}-hint`} aria-invalid={Boolean(result?.error)}
              onChange={(event) => {
                setRecipients(event.target.value)
                if (result?.error) setResult(null)
              }} />
            <small id={`${id}-hint`} className={result?.error ? 'field-error' : undefined}
              role={result?.error ? 'alert' : undefined}>
              {result?.error ?? 'Enter one email address per line.'}
            </small>
          </div>
          {result !== null && result.issues.length > 0 && <div className="notice notice-error invitation-issues" role="status">
            {result.submitted > 0 && <p>{submittedMessage(result.submitted)}</p>}
            <p>These addresses need attention.</p>
            <ul>{result.issues.map((issue) => <li key={issue.recipient}>
              <strong>{issue.recipient}</strong> {issue.message}
            </li>)}</ul>
          </div>}
          <div className="exchange-dialog-actions">
            <button type="button" className="secondary" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
            <button disabled={pending}>{pending ? 'Sending invitations…' : 'Send invitations'}</button>
          </div>
        </form>
      </dialog>
    </>
  )
}
