import { notFound } from 'next/navigation'
import { joinExchange } from '@/app/actions'
import { database, isToken } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const notices: Record<string, string> = {
  details: 'Enter a name up to 80 characters and a wishlist up to 2,000 characters.',
  email: 'Enter a valid email address.',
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
          <p>Add your name and wishlist to join as a Gift Giver.</p>
          {message && <p className="notice" role="status">{message}</p>}
          <form action={joinExchange.bind(null, invite)}>
            <label>Your name<input name="name" autoComplete="name" maxLength={80} required /></label>
            <label>Your wishlist <textarea name="wishlist" maxLength={2000} rows={5} /></label>
            <label>Email address (optional)
              <input name="email" type="email" autoComplete="email" maxLength={254} aria-describedby="email-hint" />
            </label>
            <small id="email-hint">Add your email to receive one message with a private link to your recipient’s wishlist after the draw. You can also bookmark your private link.</small>
            <button>Join exchange</button>
          </form>
        </>
      ) : <p>Names have been drawn and the invitation is closed.</p>}
    </section>
  )
}
