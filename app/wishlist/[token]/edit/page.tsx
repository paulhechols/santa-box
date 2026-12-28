import { ExchangeDetails } from '@/app/exchange-details'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/app/site-header'
import { database, isToken } from '@/lib/supabase'
import { WishlistEditor } from './wishlist-editor'

export const dynamic = 'force-dynamic'

export default async function EditWishlist({ params }: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  if (!isToken(token)) notFound()
  const db = database()
  const details = (await db?.rpc('santa_exchange_details', { guest_token: token }))?.data
  const result = await db?.rpc('santa_own_wishlist', { guest_token: token }).maybeSingle()
  if (result?.error) throw new Error('Could not load own wishlist')
  const data = result?.data
  if (!data) notFound()
  const assignment = await db?.rpc('santa_wishlist', { guest_token: token }).select('recipient_name').maybeSingle()

  return (
    <>
      <SiteHeader giftExchange={{ token, drawn: Boolean(assignment?.data?.recipient_name), current: 'own' }} />
      <main className="wishlist-page wishlist-edit">
        <p className="exchange-label">{data.exchange_name}</p>
        <h1>Edit my wishlist</h1>
        <p>Update your gift ideas for {data.exchange_name}.</p>
        <WishlistEditor token={token} wishlist={data.wishlist} />
        <ExchangeDetails details={details} />
      </main>
    </>
  )
}
