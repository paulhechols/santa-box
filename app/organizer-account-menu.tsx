'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { signOut } from './actions'

export function OrganizerAccountMenu({ name }: { name?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const firstName = name?.split(' ')[0]

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  return (
    <div ref={root} className="header-account" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget) setOpen(false)
    }} onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }
    }}>
      <button ref={trigger} className="header-account-trigger" type="button"
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{firstName ? `Hi, ${firstName}` : 'Your account'}</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id={id} className="header-account-options" hidden={!open}>
        {name && <p className="header-account-name">{name}</p>}
        <Link href="/organizer" onClick={() => setOpen(false)}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="7" width="18" height="14" rx="2" /><path d="M3 11h18M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
          </svg>
          Your exchanges
        </Link>
        <form action={signOut}>
          <button type="submit">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 17l5-5-5-5m5 5H3m12-8h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
            </svg>
            Sign out
          </button>
        </form>
      </div>
    </div>
  )
}
