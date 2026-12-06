import { ExchangeMenu } from './exchange-menu'
import { InvitationLink } from './invitation-link'
import { createExchange, drawExchange, emailInvitation, signOut } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'
import { appUrl, database, requireOrganizer } from '@/lib/supabase'
import type { DeliveryState, Exchange } from '@/lib/database.types'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const notices: Record<string, string> = {
  name: 'Enter an exchange name between 1 and 100 characters.',
  error: 'The exchange action could not be completed.',
  too_few: 'At least two Gift Givers must join before you draw names.',
  drawn: 'Names have been drawn. Refresh this page to check delivery status.',
  'invite-address': 'Enter a valid email address to send an invitation.',
  'invite-unavailable': 'Emailing invitations is unavailable for this address. You can still copy and share the link.',
  'invite-accepted': 'The email provider accepted your invitation for sending.',
  'invite-closed': 'The invitation is closed.',
  'invite-duplicate': 'An invitation was already requested for that address. You can also share the link directly.',
  'invite-limited': 'You’ve reached the invitation email limit. Try again later or share the link directly.',
  'invite-unknown': 'We couldn’t confirm the invitation email was sent. Check with the recipient or share the link directly.',
  'invite-failed': 'We couldn’t send the invitation. Try again or share the link directly.',
  renamed: 'Exchange renamed.',
  'rename-failed': 'We couldn’t rename the exchange. Open the menu and try again.',
  'rename-missing': 'That exchange is no longer available. Choose an exchange from your dashboard.',
  deleted: 'Exchange deleted.',
  'delete-failed': 'We couldn’t delete the exchange. Try again.',
  'delete-missing': 'That exchange is no longer available.',
}

const successNotices = new Set(['drawn', 'invite-accepted', 'renamed', 'deleted'])

const statuses: Record<DeliveryState, string> = {
  accepted: 'Accepted by email provider', queued: 'Queued', sending: 'Sending',
  failed: 'Failed', unknown: 'Delivery unknown',
}

function ExchangeCard({ exchange }: { exchange: Exchange }) {
  const drawn = Boolean(exchange.drawn_at)
  return (
    <section className="panel exchange-card">
      <div className="exchange-heading">
        <div className="exchange-card-top">
          <span className={drawn ? 'badge badge-neutral' : 'badge'}>{drawn ? 'Names drawn' : 'Invitation open'}</span>
          <ExchangeMenu id={exchange.id} name={exchange.name} />
        </div>
        <div className="exchange-card-title"><h2>{exchange.name}</h2><p>{exchange.participants} {exchange.participants === 1 ? 'Gift Giver' : 'Gift Givers'} joined</p></div>
      </div>
      {drawn ? (
        <div className="delivery">
          <h3>Assignment emails</h3>
          <dl className="delivery-stats">
            {Object.entries(statuses).map(([state, label]) => {
              const count = exchange.delivery[state as DeliveryState]
              return count ? <div key={state}><dt>{label}</dt><dd className={`badge count count-${state}`}>{count}</dd></div> : null
            })}
          </dl>
          {Object.keys(exchange.delivery).length === 0 && <p>No Gift Givers requested an assignment email.</p>}
          {Boolean(exchange.delivery.accepted) && <small>Provider acceptance confirms the email was accepted for sending.</small>}
        </div>
      ) : (
        <div className="share-exchange">
          <div className="invite-givers">
            <h3>Invite Gift Givers</h3>
            <InvitationLink url={new URL(`/join/${exchange.invite}`, appUrl()).href} />
          </div>
          <form className="invitation-email-form" action={emailInvitation.bind(null, exchange.id)}>
            <label>Recipient email<input type="email" name="recipient" autoComplete="off" maxLength={254} required /></label>
            <button className="secondary">Email invitation</button>
          </form>
          <form className="draw-form" action={drawExchange}>
            <p>Drawing names closes this invitation.</p>
            <input type="hidden" name="exchange" value={exchange.id} />
            <button>Draw names</button>
          </form>
        </div>
      )}
    </section>
  )
}

export default async function Organizer({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const owner = await requireOrganizer()
  const { notice } = await searchParams
  const db = database()
  const { data, error } = await db?.rpc('santa_dashboard', { owner }) ?? {}
  const success = Boolean(notice && successNotices.has(notice))
  const message = typeof notice === 'string' && Object.hasOwn(notices, notice) ? notices[notice] : null

  return (
    <>
      <SiteHeader />
      <main className="organizer-page">
        <div className="organizer-heading"><h1>Your exchanges</h1><form action={signOut}><button className="secondary">Sign out</button></form></div>
        {message && <p className={`notice ${success ? 'notice-success' : 'notice-error'}`} role="status">{success && <img src="/brand/success.svg" width={16} height={16} alt="" />}{message}</p>}
        {!db && <p>Exchange storage needs a Supabase server key.</p>}
        {error && <p>Exchanges could not be loaded. Check the Supabase migration and server configuration.</p>}
        {db && !error && (
          <div className="organizer-grid">
            <section className="panel organizer-create">
              <h2>Start an exchange</h2>
              <form action={createExchange}>
                <label>Exchange name<input name="name" maxLength={100} placeholder="e.g. Office Secret Santa" required /></label>
                <button>Create exchange</button>
              </form>
            </section>
            <div className="exchange-list">
              {data?.map((exchange) => <ExchangeCard key={exchange.id} exchange={exchange} />)}
            </div>
          </div>
        )}
      </main>
    </>
  )
}
