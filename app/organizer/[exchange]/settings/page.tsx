import Link from 'next/link'
import { notFound } from 'next/navigation'
import { saveExchangeDetails, saveEmailPreferences } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { database, isToken, requireOrganizer } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function Settings({ params, searchParams }: {
  params: Promise<{ exchange: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const owner = await requireOrganizer()
  const { exchange } = await params
  if (!isToken(exchange)) notFound()
  const result = await database()?.rpc('santa_exchange_settings', { owner, exchange })
  if (result?.error) throw new Error('Could not load gift exchange settings')
  const details = result?.data
  if (!details) notFound()
  const { notice } = await searchParams

  return (
    <>
      <SiteHeader />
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
            <label>Name<input name="name" required maxLength={100} defaultValue={details.name} /></label>
            <label>Gift budget per person (USD)
              <input name="budget" type="number" min={0} max={100_000} step="0.01" placeholder="100.00"
                defaultValue={details.budget_cents === undefined ? undefined : details.budget_cents / 100} />
            </label>
            <div className="settings-dates">
              <label>Exchange date<input name="date" type="date" defaultValue={details.event_date} /></label>
              <label>Time<input name="time" type="time" defaultValue={details.event_time?.slice(0, 5)} /></label>
              <label>Time zone
                <input name="zone" list="exchange-zones" placeholder="America/Chicago" defaultValue={details.time_zone} />
                <datalist id="exchange-zones">
                  {[...Intl.supportedValuesOf('timeZone'), 'UTC'].map((zone) => <option key={zone} value={zone} />)}
                </datalist>
              </label>
            </div>
            <label>Location or meeting link<input name="location" maxLength={300} defaultValue={details.location} /></label>
            <label>Notes for Gift Givers<textarea name="notes" maxLength={2000} rows={3} defaultValue={details.notes} /></label>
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
