'use client'

import { useActionState } from 'react'
import { rememberExchange } from '@/app/remembered-exchange-actions'

export function RememberExchange({ token, remembered }: { token: string; remembered: boolean }) {
  const [result, submit, pending] = useActionState(() => rememberExchange(token), null)

  return (
    <form action={submit} className="remember-exchange">
      {!remembered && result !== 'saved' && (
        <button type="submit" className="guest-text-action" aria-describedby="remember-device-help" disabled={pending}>
          {pending ? 'Remembering…' : 'Remember on this device'}
        </button>
      )}
      <small id="remember-device-help" role="status">
        {remembered || result === 'saved'
          ? 'Exchange remembered on this device. You can forget it from the homepage.'
          : result === 'error'
            ? 'Couldn’t remember this exchange. Try again or bookmark this page.'
            : 'Use a device you trust. You can forget it from the homepage.'}
      </small>
    </form>
  )
}
