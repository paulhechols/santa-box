import Link from 'next/link'
import { ConfirmExchangeEmail } from './confirm-exchange-email'
import { ExchangeMenu } from './exchange-menu'
import { InvitationEmailDialog } from './invitation-email-dialog'
import { InvitationLink } from './invitation-link'
import { appUrl } from '@/lib/supabase'
import { exchangeDetailLines } from '@/lib/exchange-details'
import type { DeliveryState, OrganizerCard } from '@/lib/database.types'

const statuses: Record<DeliveryState, string> = {
  accepted: 'Accepted by email provider', queued: 'Queued', sending: 'Sending',
  failed: 'Failed', unknown: 'Delivery unknown',
}

export function ExchangeCard({ exchange, justCreated = false, emailEnabled }: {
  exchange: OrganizerCard; justCreated?: boolean; emailEnabled: boolean
}) {
  const drawn = Boolean(exchange.drawn_at)
  const pending = exchange.pending_invites ?? 0
  const exclusions = exchange.exclusions_to_review ?? 0
  const date = exchange.details?.event_date
  const shortDate = date && new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'))
  const budget = exchangeDetailLines(exchange.details).find(({ label }) => label === 'Gift budget')?.value
  const detail = [shortDate, budget].filter(Boolean).join(' · ')
  return (
    <section className={`panel exchange-card${justCreated ? ' exchange-card-created' : ''}`}>
      <div className="exchange-heading">
        <div className="exchange-card-top">
          <span className={drawn ? 'badge badge-neutral' : 'badge'}>{drawn ? 'Names drawn' : 'Invitation open'}</span>
          <ExchangeMenu id={exchange.id} name={exchange.name} />
        </div>
        <div className="exchange-card-title">
          <h2>{exchange.name}</h2>
          <p>{exchange.participants} {exchange.participants === 1 ? 'Gift Giver' : 'Gift Givers'} joined</p>
          {detail && <small>{detail}</small>}
        </div>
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
          <ConfirmExchangeEmail exchange={exchange.id} resend />
          {Boolean(exchange.delivery.accepted) && <small>Provider acceptance confirms the email was accepted for sending.</small>}
        </div>
      ) : (
        <div className="share-exchange">
          <div className="invite-givers">
            <h3>Invite Gift Givers</h3>
            <div className="invitation-options">
              <InvitationLink url={new URL(`/join/${exchange.invite}`, appUrl()).href} labelVisible={false} />
              <span className="invitation-or">or</span>
              <InvitationEmailDialog exchangeId={exchange.id} exchangeName={exchange.name} />
            </div>
          </div>
          {pending > 0 && <div className="exchange-reminders">
            <small>{pending} email {pending === 1 ? 'invitation' : 'invitations'} pending</small>
            {emailEnabled && Boolean(exchange.eligible_reminders) && <ConfirmExchangeEmail exchange={exchange.id} />}
          </div>}
          <div className="exchange-draw">
            {exchange.participants < 2
              ? <small>At least 2 Gift Givers need to join before you can draw names.</small>
              : <>
                {exclusions > 0 && <small>{exclusions} {exclusions === 1 ? 'exclusion needs' : 'exclusions need'} review</small>}
                <Link className="button-link" href={`/organizer/${exchange.id}/review`}>Review &amp; draw names</Link>
              </>}
          </div>
        </div>
      )}
    </section>
  )
}
