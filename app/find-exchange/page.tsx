import { SiteHeader } from '@/app/site-header'
import { requestExchangeLink } from './actions'

export default async function FindExchange({ searchParams }: {
  searchParams: Promise<{ status?: string }>
}) {
  const { status } = await searchParams
  const invalid = status === 'invalid'
  return (
    <>
      <SiteHeader />
      <main className="wishlist-page">
        <h1>Find my gift exchange</h1>
        {status === 'sent' ? (
          <p className="notice notice-success" role="status">
            If you joined with that email address, check your inbox for a private link from Santa Box.
          </p>
        ) : (
          <form className="panel settings-panel" action={requestExchangeLink}>
            {status === 'expired' && <p className="notice notice-error" role="status">This link is no longer available. Request a new one below.</p>}
            <p>Enter the email address you used to join. We’ll send you a new private link.</p>
            <label>Email address
              <input name="email" type="email" autoComplete="email" required maxLength={254}
                aria-invalid={invalid || undefined} aria-describedby={invalid ? 'recovery-email-error' : undefined} />
            </label>
            {invalid && <small className="field-error" id="recovery-email-error">Enter a valid email address.</small>}
            <button type="submit">Email me a link</button>
          </form>
        )}
      </main>
    </>
  )
}
