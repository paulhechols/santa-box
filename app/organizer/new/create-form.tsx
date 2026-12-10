'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createExchange } from '@/app/actions'
import { ScheduleInput } from './schedule-input'

export function CreateForm({ children }: { children: ReactNode }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [reminder, setReminder] = useState(false)
  const preferences = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    if (preferences.current && window.matchMedia('(max-width: 700px)').matches) preferences.current.open = false
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const data = new FormData(event.currentTarget)
    setError('')
    startTransition(async () => {
      try {
        const errorMessage = await createExchange(data)
        if (errorMessage) setError(errorMessage)
      } catch {
        setError('The exchange couldn’t be confirmed. Check Your exchanges before trying again.')
      }
    })
  }

  return (
    <form onSubmit={submit} className="exchange-setup-form">
      {error && <p role="alert" className="notice notice-error">{error}</p>}
      <div className="settings-grid">
        <section className="panel settings-panel setup-details">
          <h2>Gift Exchange details</h2>
          {children}
        </section>
        <details ref={preferences} className="panel settings-panel setup-preferences" open>
          <summary>
            <h2>Email updates and reminders</h2>
            <small>Optional</small>
          </summary>
          <div className="setup-preference-fields">
            <label className="settings-check"><input type="checkbox" name="digest" />Daily organizer update</label>
            <small>Get one email a day while invitations are open.</small>
            <label className="settings-check">
              <input type="checkbox" name="schedule_reminder" checked={reminder} onChange={(event) => setReminder(event.target.checked)} />
              Send an automatic reminder
            </label>
            {reminder && <ScheduleInput name="reminder" label="Automatic reminder date" required />}
            <small>Choose a date to remind pending email invitees. Email options need a time zone.</small>
          </div>
        </details>
      </div>
      <div className="setup-actions">
        <button disabled={pending}>{pending ? 'Creating exchange…' : 'Create exchange'}</button>
        <Link href="/organizer" className="button-link secondary">Cancel</Link>
      </div>
    </form>
  )
}
