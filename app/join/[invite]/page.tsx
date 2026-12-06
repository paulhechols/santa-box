import { notFound } from 'next/navigation'
import { joinExchange } from '@/app/actions'
import { database, isToken } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const notices: Record<string, string> = {
  details: 'Enter a name up to 80 characters and a wishlist up to 2,000 characters.',
  phone: 'Enter a 10-digit U.S. number or include + and the country code.',
  duplicate: 'This number already has an SMS opt-in for the exchange.',
  error: 'Your entry could not be saved. Please try again.',
}

export default async function InvitePage({ params, searchParams }: {
  params: Promise<{ invite: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const { invite } = await params
  if (!isToken(invite)) notFound()
  const db = database()
  if (!db) return <section className="panel"><h1>Join an exchange</h1><p>Invitations will be available once exchange storage is configured.</p></section>
  const { data, error } = await db.rpc('santa_invite', { invite_token: invite }).maybeSingle()
  if (error) throw new Error('Could not look up invitation')
  if (!data) notFound()
  const { notice } = await searchParams
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : null

  return (
    <section className="panel hero">
      <h1>{data.name}</h1>
      {data.is_open ? (
        <>
          <p>Add your name and wishlist to join the exchange.</p>
          {message && <p className="notice" role="status">{message}</p>}
          <form action={joinExchange.bind(null, invite)}>
            <label>Your name<input name="name" autoComplete="name" maxLength={80} required /></label>
            <label>Your wishlist <textarea name="wishlist" maxLength={2000} rows={5} /></label>
            <label>Mobile number for SMS (optional)
              <input name="phone" type="tel" autoComplete="tel" maxLength={32} placeholder="(202) 555-0123" aria-describedby="phone-hint" />
            </label>
            <small id="phone-hint">For international numbers, start with + and the country code.</small>
            <label className="consent"><input name="sms" type="checkbox" />
              <span>Text me one Santa Box assignment message at this number. Message and data rates may apply. Reply STOP to opt out.</span>
            </label>
            <button>Join exchange</button>
          </form>
        </>
      ) : <p>Names have been drawn and the invitation is closed.</p>}
    </section>
  )
}
