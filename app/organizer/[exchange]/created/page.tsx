import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/app/site-header'
import { isToken, requireOrganizerAccount } from '@/lib/supabase'
import { ExchangeCard } from '../../exchange-card'
import { organizerCards } from '../../organizer-cards'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export default async function CreatedExchange({ params }: { params: Promise<{ exchange: string }> }) {
  const organizer = await requireOrganizerAccount()
  const owner = organizer.id
  const { exchange } = await params
  if (!isToken(exchange)) notFound()
  const { data, error, emailEnabled } = await organizerCards(owner, exchange)
  if (error) throw new Error('Could not load your gift exchange')
  const card = data?.[0]
  if (!card) notFound()

  return (
    <>
      <SiteHeader organizer={organizer.user_metadata} />
      <main className="organizer-page created-exchange">
        <Link href="/organizer" className="organizer-back"><span aria-hidden="true">← </span>Your exchanges</Link>
        <h1>Your Gift Exchange</h1>
        <p className="notice notice-success" role="status">
          <img src="/brand/success.svg" width={16} height={16} alt="" />
          Gift Exchange created. Share the link or email your invitations.
        </p>
        <ExchangeCard exchange={card} emailEnabled={emailEnabled} justCreated />
      </main>
    </>
  )
}
