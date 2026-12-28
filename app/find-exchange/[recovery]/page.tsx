import { notFound } from 'next/navigation'
import { SiteHeader } from '@/app/site-header'
import { isToken } from '@/lib/supabase'
import { openRecoveredExchange } from '../actions'

export default async function OpenExchange({ params }: { params: Promise<{ recovery: string }> }) {
  const { recovery } = await params
  if (!isToken(recovery)) notFound()
  return (
    <>
      <SiteHeader />
      <main className="wishlist-page">
        <h1>Open my gift exchange</h1>
        <form className="panel settings-panel" action={openRecoveredExchange.bind(null, recovery)}>
          <p>Open your exchange to get back to your wishlist.</p>
          <button type="submit">Open exchange</button>
        </form>
      </main>
    </>
  )
}
