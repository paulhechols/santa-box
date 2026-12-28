import { ExchangeDetails } from '@/app/exchange-details'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/app/site-header'
import { WishlistItems } from './wishlist-items'
import { RememberExchange } from './remember-exchange'
import { rememberedExchangeToken } from '@/lib/remembered-exchange'
import { database, isToken } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function PrivateWishlist({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!isToken(token)) notFound()
  const db = database()
  const result = await db?.rpc('santa_wishlist', { guest_token: token }).maybeSingle()
  if (result?.error) throw new Error('Could not look up wishlist')
  const details = (await db?.rpc('santa_exchange_details', { guest_token: token }))?.data
  const data = result?.data
  if (db && !data) notFound()
  const remembered = data ? (await rememberedExchangeToken())?.toLowerCase() === token.toLowerCase() : false
  return (
    <>
      <SiteHeader giftExchange={data ? { token, drawn: Boolean(data.recipient_name), current: data.recipient_name ? 'recipient' : undefined } : undefined} />
      {!data ? <main className="wishlist-page"><h1>Private wishlist</h1><p>Wishlists will be available once exchange storage is configured.</p></main>
        : data.recipient_name ? (
          <main className="wishlist-page recipient-wishlist">
            <p className="exchange-label">{data.exchange_name}</p>
            <h1>{data.recipient_name}’s wishlist</h1>
            {data.wishlist?.trim() ? <WishlistItems wishlist={data.wishlist} />
              : <p className="panel empty-wishlist">Your recipient left their wishlist open to surprises.</p>}
            <div className="recipient-wishlist-actions">
              <Link className="button-link secondary" href={`/wishlist/${token}/edit`}>Edit my wishlist</Link>
              <RememberExchange token={token} remembered={remembered} inWishlist />
            </div>
            <ExchangeDetails details={details} asCard />
          </main>
        ) : (
          <main className="waiting-page">
            <img className="corner-post" src="/brand/corner-post.svg" width={1440} height={760} alt="" />
            <div className="waiting-stack">
              <section className="panel waiting-card">
                <span className="hat-tile"><img src="/brand/hat.svg" width={33} height={16.1} alt="" /></span>
                <p className="exchange-label">{data.exchange_name}</p>
                <h1>You’re in the exchange</h1>
                <p className="waiting-intro">Bookmark this private link. It will open your recipient’s wishlist after the draw.</p>
                <Link className="button-link" href={`/wishlist/${token}/edit`}>Edit my wishlist</Link>
                <RememberExchange token={token} remembered={remembered} />
                <Link className="guest-text-action" href={`/wishlist/${token}/exclusions`}>Edit draw exclusions</Link>
              </section>
              <ExchangeDetails details={details} asCard />
            </div>
          </main>
        )}
    </>
  )
}
