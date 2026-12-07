'use client'

import { useEffect, useId, useRef, useState } from 'react'

export function InvitationLink({ url, labelVisible = true }: { url: string; labelVisible?: boolean }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
  }, [])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      if (timer.current !== null) clearTimeout(timer.current)
      setStatus('manual')
      input.current?.focus()
      input.current?.select()
      return
    }
    if (timer.current !== null) clearTimeout(timer.current)
    setStatus('copied')
    timer.current = setTimeout(() => setStatus('idle'), 2000)
  }

  return (
    <div className="field-group">
      <label htmlFor={id} className={labelVisible ? undefined : 'visually-hidden'}>Invitation link</label>
      <div className="invitation-link-control">
        <input ref={input} id={id} value={url} readOnly />
        <button type="button" aria-label="Copy invitation link" className="invitation-copy"
          data-copied={status === 'copied'} onClick={copyLink}>
          <img src={status === 'copied' ? '/brand/invitation-copied.svg' : '/brand/invitation-copy.svg'}
            width={18} height={18} alt="" />
          {status === 'copied' && <span aria-hidden="true">Copied</span>}
        </button>
      </div>
      <span className="visually-hidden" role="status">{status === 'copied' ? 'Copied' : ''}</span>
      {status === 'manual' && <small role="status">Copy the selected link to share it.</small>}
    </div>
  )
}
