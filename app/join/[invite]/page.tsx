import { ExclusionFields } from '@/app/exclusion-fields'
import { ExchangeDetails } from '@/app/exchange-details'
import { notFound } from 'next/navigation'
import { joinExchange } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { database, isToken } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const notices: Record<string, string> = {
  details: 'Enter a name up to 80 characters and a wishlist up to 2,000 characters.',
  email: 'Enter a valid email address.',
  exclusions: 'Use up to 10 other names and 80 characters per name.',
  duplicate: 'This email address has already joined this exchange.',
  error: 'Your entry could not be saved. Please try again.',
}

export default async function InvitePage({ params, searchParams }: {
  params: Promise<{ invite: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const { invite } = await params
  if (!isToken(invite)) notFound()
  const db = database()
  const result = await db?.rpc('santa_invite', { invite_token: invite }).maybeSingle()
  if (result?.error) throw new Error('Could not look up invitation')
  const details = (await db?.rpc('santa_exchange_details', { invite_token: invite }))?.data
  const data = result?.data
  if (db && !data) notFound()
  const { notice } = await searchParams
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : null
  const emailError = notice === 'email' || notice === 'duplicate'

  return (
    <>
      <SiteHeader />
      {!data ? <main className="wishlist-page"><h1>Join an exchange</h1><p>Invitations will be available once exchange storage is configured.</p></main>
        : data.is_open ? (
          <main className="invite-page">
            <div className="invite-intro">
              <h1>{data.name}</h1>
              <p>You’re invited to join as a Gift Giver.</p>
            </div>
            <form className="panel invite-form" aria-labelledby="join-heading" action={joinExchange.bind(null, invite)}>
              <div className="join-form-heading">
                <h2 id="join-heading">Join this exchange</h2>
                <p>Only your name and email are required.</p>
              </div>
              {message && !emailError && <p className="notice notice-error" role="status">{message}</p>}
              <label>Your name
                <input name="name" autoComplete="name" maxLength={80} pattern={String.raw`.*\S.*`} placeholder="First and last name" required />
              </label>
              <div className="field-group">
                <label>Email address
                  <input name="email" type="email" autoComplete="email" maxLength={254} pattern={String.raw`.+@.+\..+`} placeholder="you@example.com" aria-describedby={emailError ? 'email-error email-hint' : 'email-hint'} aria-invalid={emailError || undefined} required />
                </label>
                {emailError && <small className="field-error" id="email-error" role="status">{message}</small>}
              </div>
              <p className="notice notice-success join-email-hint" id="email-hint">We’ll email your private link to your recipient’s wishlist after the draw.</p>
              <div className="join-submit">
                <small className="join-submit-hint">Enter your name and email to join.</small>
                <button type="submit">Join exchange</button>
              </div>
              <section className="join-optional" aria-labelledby="join-optional-heading">
                <div className="join-form-heading">
                  <h2 id="join-optional-heading">Optional details</h2>
                  <p>You can skip both and still join the draw.</p>
                </div>
                <details className="join-disclosure" open={notice === 'details' || undefined}>
                  <summary>Add a wishlist</summary>
                  <div className="join-disclosure-fields">
                    <label>Gift ideas
                      <textarea name="wishlist" maxLength={2000} rows={3} placeholder={'A good coffee mug\nhttps://example.com/gift'} aria-describedby="wishlist-limit" />
                    </label>
                    <small id="wishlist-limit">One per line · 2,000 characters max</small>
                  </div>
                </details>
                <details className="join-disclosure" open={notice === 'exclusions' || undefined}>
                  <summary>Who shouldn’t you draw?</summary>
                  <div className="join-disclosure-fields">
                    <p>You can add names before they join.</p>
                    <ExclusionFields withinOptionalSection />
                  </div>
                </details>
              </section>
            </form>
            <ExchangeDetails details={details} />
          </main>
        ) : (
          <main className="wishlist-page">
            <section className="panel closed-invite">
              <span className="badge badge-neutral">Invitation closed</span>
              <h1>{data.name}</h1>
              <p>Names have been drawn and the invitation is closed. If you already joined, open your private wishlist link.</p>
            </section>
          </main>
        )}
    </>
  )
}
