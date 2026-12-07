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
              <span className="badge">You’re invited</span>
              <h1>{data.name}</h1>
              <p>Enter your details and add gift ideas before you join.</p>
              <ExchangeDetails details={details} />
            </div>
            <form className="panel invite-form" action={joinExchange.bind(null, invite)}>
              {message && !emailError && <p className="notice notice-error" role="status">{message}</p>}
              <label>Your name<input name="name" autoComplete="name" maxLength={80} placeholder="First and last name" required /></label>
              <div className="field-group">
                <label>Email address
                  <input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" aria-describedby={emailError ? 'email-error email-hint' : 'email-hint'} aria-invalid={emailError || undefined} required />
                </label>
                {emailError && <small className="field-error" id="email-error" role="status">{message}</small>}
                <small id="email-hint">We’ll email your private link to your recipient’s wishlist after the draw.</small>
              </div>
              <section className="wishlist-entry" aria-labelledby="create-wishlist">
                <h2 id="create-wishlist">Create your wishlist</h2>
                <p id="wishlist-hint">Add one gift idea per line. Type an idea or paste a product link.</p>
                <label>Gift ideas (optional)
                  <textarea name="wishlist" maxLength={2000} rows={3} placeholder="Type an idea or paste a link" aria-describedby="wishlist-hint wishlist-limit" />
                </label>
                <small id="wishlist-limit">Up to 2,000 characters.</small>
              </section>
              <section className="wishlist-entry" aria-labelledby="join-exclusions">
                <h2 id="join-exclusions">Draw exclusions</h2>
                <p>Add names even if those people haven’t joined yet.</p>
                <ExclusionFields />
              </section>
              <button>Join exchange</button>
            </form>
            <p className="invite-account">Gift Givers can join without an account.</p>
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
