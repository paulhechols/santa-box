import { ExchangeDetails } from '@/app/exchange-details'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { editWishlist } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { database, isToken } from '@/lib/supabase'
import { WishlistItems } from '../wishlist-items'

export const dynamic = 'force-dynamic'

export default async function EditWishlist({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const { token } = await params
  if (!isToken(token)) notFound()
  const db = database()
  const details = (await db?.rpc('santa_exchange_details', { guest_token: token }))?.data
  const result = await db?.rpc('santa_own_wishlist', { guest_token: token }).maybeSingle()
  if (result?.error) throw new Error('Could not load own wishlist')
  const data = result?.data
  if (!data) notFound()
  const { notice } = await searchParams

  return (
    <>
      <SiteHeader />
      <main className="wishlist-page wishlist-edit">
        <p className="exchange-label">{data.exchange_name}</p>
        <h1>Edit my wishlist</h1>
        <p>Update your gift ideas for {data.exchange_name}.</p>
        {notice === 'saved' && <p className="notice notice-success" role="status">
          <img src="/brand/success.svg" width={16} height={16} alt="" /> Wishlist saved.
        </p>}
        {(notice === 'limit' || notice === 'error') && <p className="notice notice-error" role="alert">
          {notice === 'limit' ? 'Use up to 2,000 characters.' : 'Your wishlist couldn’t be saved. Please try again.'}
        </p>}
        <form action={editWishlist.bind(null, token)}>
          <div className="field-group">
            <label htmlFor="gift-ideas">Gift ideas (optional)</label>
            <textarea id="gift-ideas" name="wishlist" rows={3} maxLength={2000}
              aria-describedby="wishlist-limit" defaultValue={data.wishlist} />
            <small id="wishlist-limit">Add one gift idea per line. Up to 2,000 characters.</small>
          </div>
          <div className="wishlist-edit-actions">
            <Link className="button-link secondary" href={`/wishlist/${token}`}>Cancel</Link>
            <button>Save wishlist</button>
          </div>
        </form>
        {data.wishlist?.trim() && (
          <section className="saved-wishlist" aria-labelledby="saved-wishlist-heading">
            <h2 id="saved-wishlist-heading">Saved wishlist</h2>
            <WishlistItems wishlist={data.wishlist} />
          </section>
        )}
        <ExchangeDetails details={details} />
      </main>
    </>
  )
}
