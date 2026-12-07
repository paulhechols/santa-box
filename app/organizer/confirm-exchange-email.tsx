'use client'

import { useId, useRef } from 'react'
import { resendAssignmentEmails, sendPendingReminders } from '@/app/actions'

export function ConfirmExchangeEmail({ exchange, resend = false }: { exchange: string; resend?: boolean }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = resend ? 'Resend assignment emails' : 'Send invitation reminders'
  const action = resend ? resendAssignmentEmails : sendPendingReminders
  return (
    <>
      <button ref={trigger} className="secondary" type="button" onClick={() => dialog.current?.showModal()}>{label}</button>
      <dialog ref={dialog} className="exchange-dialog" aria-labelledby={id} onClose={() => trigger.current?.focus()}>
        <h2 id={id}>{label}?</h2>
        <p>{resend ? 'Eligible Gift Givers will receive their existing private assignment links.'
          : 'Santa Box will email Gift Givers you invited here who still haven’t joined or been sent a reminder.'}</p>
        <form action={action.bind(null, exchange)} className="exchange-dialog-actions">
          <button type="button" className="secondary" autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
          <button>{label}</button>
        </form>
      </dialog>
    </>
  )
}
