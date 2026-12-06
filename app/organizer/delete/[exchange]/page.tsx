import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteExchange } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { database, isToken, requireOrganizer } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function ConfirmDelete({ params }: { params: Promise<{ exchange: string }> }) {
  const owner = await requireOrganizer()
  const { exchange } = await params
  if (!isToken(exchange)) notFound()
  const db = database()
  const result = await db?.rpc('santa_dashboard', { owner })
  if (result?.error) throw new Error('Could not load the exchange')
  const entry = result?.data?.find(({ id }) => id === exchange)
  if (!entry) notFound()

  return (
    <>
      <SiteHeader />
      <main className="wishlist-page">
        <section className="panel account-panel">
          <h1>Delete {entry.name}?</h1>
          <p>This permanently deletes the exchange, Gift Givers’ wishlists, and assignments. The invitation and private links will stop working.</p>
          <form action={deleteExchange.bind(null, exchange)}><button className="danger">Delete exchange</button></form>
          <Link href="/organizer">Cancel</Link>
        </section>
      </main>
    </>
  )
}
