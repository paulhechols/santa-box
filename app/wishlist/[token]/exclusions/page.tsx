import Link from 'next/link'
import { notFound } from 'next/navigation'
import { saveGuestExclusions } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { ExclusionFields } from '@/app/exclusion-fields'
import { database, isToken } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function GuestExclusions({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const { token } = await params
  if (!isToken(token)) notFound()
  const result = await database()?.rpc('santa_guest_exclusions', { guest_token: token })
  if (result?.error) throw new Error('Could not load draw exclusions')
  const data = result?.data
  if (!data) notFound()
  const { notice } = await searchParams
  return (
    <>
      <SiteHeader giftExchange={{ token, drawn: false }} />
      <main className="wishlist-page">
        <p className="exchange-label">{data.name}</p>
        <h1>Draw exclusions</h1>
        <p className="settings-intro">Add names anytime before the draw, even if those people haven’t joined yet.</p>
        <form className="panel settings-panel" action={saveGuestExclusions.bind(null, token)}>
          {notice === 'saved' && <p className="notice notice-success" role="status">Exclusions saved.</p>}
          {notice === 'error' && <p className="notice notice-error" role="alert">Check your names and try again.</p>}
          <ExclusionFields partner={data.partner} others={data.others} />
          <small>Your organizer can review unclear name matches before drawing.</small>
          <div className="wishlist-edit-actions">
            <Link className="button-link secondary" href={`/wishlist/${token}`}>Cancel</Link>
            <button>Save exclusions</button>
          </div>
        </form>
      </main>
    </>
  )
}
