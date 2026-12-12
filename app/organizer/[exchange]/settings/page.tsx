import { ExchangeDetailFields } from '../../exchange-detail-fields'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { saveExchangeDetails, saveEmailPreferences } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { database, isToken, requireOrganizerAccount } from '@/lib/supabase'
import { ScheduleInput } from '../../new/schedule-input'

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
  const scheduledEmails = details.daily_digest || Boolean(details.reminder_on)
  const missingEmailZone = notice === 'email-error' && !details.time_zone && !details.drawn_at
  const errors: Record<string, string> = {
    error: 'Settings couldn’t be saved. Check the fields and try again.',
    'details-error': 'Exchange details couldn’t be saved. Check the fields and try again.',
    'details-no-zone': scheduledEmails
      ? 'Turn off daily updates and automatic reminders before clearing the time zone.'
      : 'Exchange details couldn’t be saved. Check the fields and try again.',
    'email-error': 'Email preferences couldn’t be saved. Check the settings and try again.',
    'reminder-error': 'Enter a valid date for the automatic reminder.',
  }
  const errorMessage = notice && Object.hasOwn(errors, notice) ? errors[notice] : null

  return (
    <>
      <SiteHeader organizer={organizer.user_metadata} />
      <main className="organizer-page exchange-settings">
        <h1>Gift Exchange settings</h1>
        <p className="settings-intro">Edit the details Gift Givers see and schedule email updates.</p>
        {notice === 'saved' && <p className="notice notice-success" role="status">Settings saved.</p>}
        {errorMessage && <p className="notice notice-error" role="alert">
          {missingEmailZone
            ? <>Choose a <a href="#exchange-zone">time zone</a> and select <strong>Save details</strong> before turning on daily updates or reminders.</>
            : errorMessage}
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
            <ScheduleInput name="reminder" label="Automatic reminder date" initialValue={details.reminder_on ?? undefined} />
            <small>
              Leave blank to turn reminders off. {details.time_zone
                ? <>Updates and reminders are due at 9 a.m. in {details.time_zone}.</>
                : <>To schedule emails, first choose a <a href="#exchange-zone">time zone</a> and select Save details.</>}
            </small>
            <button className="secondary">Save preferences</button>
          </form>}
        </div>
        <Link href="/organizer" className="settings-back">Back to your exchanges</Link>
      </main>
    </>
  )
}
