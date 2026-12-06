import { createExchange, drawExchange, signOut } from '@/app/actions'
import { appUrl, database, requireOrganizer } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const notices: Record<string, string> = {
  name: 'Enter an exchange name between 1 and 100 characters.',
  setup: 'Exchange storage needs a Supabase server key.',
  error: 'The exchange action could not be completed.',
  too_few: 'At least two Gift Givers must join before you draw names.',
  drawn: 'Names have been drawn. Refresh this page to check delivery status.',
}

const statuses = {
  queued: 'Queued', sending: 'Sending', accepted: 'Accepted by provider', delivered: 'Delivered',
  failed: 'Failed', unknown: 'Delivery unknown', test: 'Simulated',
}

export default async function Organizer({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const owner = await requireOrganizer()
  const { notice } = await searchParams
  const db = database()
  const { data, error } = await db?.rpc('santa_dashboard', { owner }) ?? {}
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : null

  return (
    <>
      <div className="heading"><h1>Your exchanges</h1><form action={signOut}><button className="quiet">Sign out</button></form></div>
      {message && <p className="notice" role="status">{message}</p>}
      {!db && <p>Exchange storage needs a Supabase server key.</p>}
      {error && <p>Exchanges could not be loaded. Check the Supabase migration and server configuration.</p>}
      {db && !error && <section className="panel">
        <h2>Start an exchange</h2>
        <form action={createExchange}>
          <label>Exchange name<input name="name" maxLength={100} required /></label>
          <button>Create exchange</button>
        </form>
      </section>}
      {data?.map((exchange) => (
        <section key={exchange.id} className="panel">
          <h2>{exchange.name}</h2>
          <p>{exchange.participants} {exchange.participants === 1 ? 'Gift Giver' : 'Gift Givers'} joined</p>
          {exchange.drawn_at ? (
            <>
              <p><strong>SMS delivery</strong></p>
              <ul className="stats">{Object.entries(statuses).map(([state, label]) => {
                const count = exchange.delivery[state as keyof typeof statuses]
                return count ? <li key={state}>{label} {count}</li> : null
              })}</ul>
              {Object.keys(exchange.delivery).length === 0 && <p>No Gift Givers opted in to texts.</p>}
            </>
          ) : (
            <>
              <label>Share this invitation link<input readOnly value={new URL(`/join/${exchange.invite}`, appUrl()).href} /></label>
              <p>Drawing names closes the invitation.</p>
              <form action={drawExchange}>
                <input type="hidden" name="exchange" value={exchange.id} />
                <button>Draw names</button>
              </form>
            </>
          )}
        </section>
      ))}
    </>
  )
}
