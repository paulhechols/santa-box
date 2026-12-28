'use client'

import { useActionState } from 'react'
import { rememberExchange } from '@/app/remembered-exchange-actions'

export function RememberExchange({ token, remembered, inWishlist = false }: {
  token: string; remembered: boolean; inWishlist?: boolean
}) {
  const [result, submit, pending] = useActionState(() => rememberExchange(token), null)
  const saved = remembered || result === 'saved'
  const showConfirmation = saved && inWishlist

  return (
    <form action={submit} className="remember-exchange">
      {!saved && (
        <button type="submit" className="guest-text-action" aria-describedby="remember-device-help" disabled={pending}>
          {pending ? 'Remembering…' : 'Remember on this device'}
        </button>
      )}
      <div role="status" className={showConfirmation ? 'remember-exchange-confirmation' : undefined}>
        {showConfirmation && <strong>Exchange remembered on this device.</strong>}
        <small id="remember-device-help">
          {showConfirmation
            ? 'Find it on the Santa Box homepage.'
            : saved
              ? 'Exchange remembered on this device. You can forget it from the homepage.'
              : result === 'error'
                ? 'Couldn’t remember this exchange. Try again or bookmark this page.'
                : 'Come back to SantaBox.io to find both wishlists after the draw. Choose a device you trust.'}
        </small>
      </div>
    </form>
  )
}
