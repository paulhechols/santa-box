import Link from 'next/link'
import { signOut } from '@/app/actions'
import { ExchangeCard } from './exchange-card'
import { organizerCards } from './organizer-cards'
import { SiteHeader } from '@/app/site-header'
import { requireOrganizer } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const notices: Record<string, string> = {
  created: 'Exchange created.',
  name: 'Enter an exchange name between 1 and 100 characters.',
  error: 'The exchange action could not be completed.',
  too_few: 'At least two Gift Givers must join before you draw names.',
  drawn: 'Names have been drawn. Refresh this page to check delivery status.',
  renamed: 'Exchange renamed.',
  'rename-failed': 'We couldn’t rename the exchange. Open the menu and try again.',
  'rename-missing': 'That exchange is no longer available. Choose an exchange from your dashboard.',
  deleted: 'Exchange deleted.',
  'delete-failed': 'We couldn’t delete the exchange. Try again.',
  'reminders-queued': 'Invitation reminders are queued.',
  'resends-queued': 'Assignment emails are queued. Refresh to check delivery status.',
  'no-reminders': 'No pending invitations are eligible for a reminder.',
  'no-resends': 'No eligible Gift Givers need an assignment email queued.',
  'resend-limited': 'Wait ten minutes between assignment resends.',
  'email-unavailable': 'Email sending is unavailable for this exchange.',
  'delete-missing': 'That exchange is no longer available.',
}

const successNotices = new Set(['created', 'drawn', 'renamed', 'deleted', 'reminders-queued', 'resends-queued'])

export default async function Organizer({ searchParams }: { searchParams: Promise<{ notice?: string; exchange?: string }> }) {
  const owner = await requireOrganizer()
  const { notice, exchange: createdId } = await searchParams
  const { data, error, emailEnabled, configured } = await organizerCards(owner)
  const success = Boolean(notice && successNotices.has(notice))
  const message = typeof notice === 'string' && Object.hasOwn(notices, notice) ? notices[notice] : null

  return (
    <>
      <SiteHeader />
      <main className="organizer-page">
        <div className="organizer-heading"><h1>Your exchanges</h1><form action={signOut}><button className="secondary">Sign out</button></form></div>
        {message && <p className={`notice ${success ? 'notice-success' : 'notice-error'}`} role="status">{success && <img src="/brand/success.svg" width={16} height={16} alt="" />}{message}</p>}
        {!configured && <p>Exchange storage needs a Supabase server key.</p>}
        {error && <p>Exchanges could not be loaded. Check the Supabase migration and server configuration.</p>}
        {configured && !error && (
          <div className="organizer-grid">
            <section className="panel organizer-create">
              <h2>Start an exchange</h2>
              <Link href="/organizer/new" className="button-link">Create a Gift Exchange</Link>
            </section>
            <div className="exchange-list">
              {data?.map((exchange) => (
                <ExchangeCard key={exchange.id} exchange={exchange} emailEnabled={emailEnabled} justCreated={notice === 'created' && createdId === exchange.id} />
              ))}
            </div>
          </div>
        )}
      </main>
    </>
  )
}
