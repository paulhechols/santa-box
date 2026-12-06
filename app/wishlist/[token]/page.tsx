import { notFound } from 'next/navigation'
import { WishlistItems } from './wishlist-items'
import { database, isToken } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function PrivateWishlist({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!isToken(token)) notFound()
  const db = database()
  if (!db) return <section className="panel"><h1>Private wishlist</h1><p>Wishlists will be available once exchange storage is configured.</p></section>
  const { data, error } = await db.rpc('santa_wishlist', { guest_token: token }).maybeSingle()
  if (error) throw new Error('Could not look up wishlist')
  if (!data) notFound()
  return (
    <section className="panel hero">
      <p>{data.exchange_name}</p>
      {data.recipient_name ? (
        <>
          <h1>{data.recipient_name}’s wishlist</h1>
          {data.wishlist
            ? <WishlistItems wishlist={data.wishlist} />
            : <p>Your recipient left their wishlist open to surprises.</p>}
        </>
      ) : (
        <>
          <h1>You’re in the exchange</h1>
          <p>Bookmark this private link. It will open your recipient’s wishlist after the draw.</p>
        </>
      )}
    </section>
  )
}
