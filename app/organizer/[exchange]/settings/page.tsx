import { ExchangeDetailFields } from '../../exchange-detail-fields'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { saveExchangeDetails, saveEmailPreferences } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { database, isToken, requireOrganizerAccount } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function Settings({ params, searchParams }: {
  params: Promise<{ exchange: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const organizer = await requireOrganizerAccount()
  const owner = organizer.id
  const { exchange } = await params
  if (!isToken(exchange)) notFound()
  const result = await database()?.rpc('santa_exchange_settings', { owner, exchange })
  if (result?.error) throw new Error('Could not load gift exchange settings')
  const details = result?.data
  if (!details) notFound()
  const { notice } = await searchParams

  return (
    <>
      <SiteHeader organizer={organizer.user_metadata} />
      <main className="organizer-page">
        <h1>Gift Exchange settings</h1>
        <p className="settings-intro">Edit the details Gift Givers see and schedule email updates.</p>
        {notice === 'saved' && <p className="notice notice-success" role="status">Settings saved.</p>}
        {notice === 'error' && <p className="notice notice-error" role="alert">
          Settings couldn’t be saved. Check the fields and save a time zone before scheduling emails.
        </p>}
        <div className="settings-grid">
          <form className="panel settings-panel" action={saveExchangeDetails.bind(null, exchange)}>
            <h2>Your Gift Exchange details</h2>
            <ExchangeDetailFields details={details} />
            <small>Budget, date, time, location, and notes are optional.</small>
            <button>Save details</button>
          </form>
          {!details.drawn_at && <form className="panel settings-panel" action={saveEmailPreferences.bind(null, exchange)}>
            <h2>Email updates and reminders</h2>
            <label className="settings-check"><input type="checkbox" name="digest" defaultChecked={details.daily_digest} />Daily organizer update</label>
            <small>Get a list of who joined and who is still pending while invitations are open.</small>
            <label>Automatic reminder date<input name="reminder" type="date" defaultValue={details.reminder_on ?? undefined} /></label>
            <small>Leave blank to turn reminders off. Updates and reminders are due at 9 a.m. in the exchange time zone.</small>
            <button className="secondary">Save preferences</button>
          </form>}
        </div>
        <Link href="/organizer" className="settings-back">Back to your exchanges</Link>
      </main>
    </>
  )
}
