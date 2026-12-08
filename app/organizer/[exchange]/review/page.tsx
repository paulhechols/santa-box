import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/app/site-header'
import { addOrganizerExclusion, drawExchange, resolveDrawExclusion } from '@/app/actions'
import { database, isToken, requireOrganizerAccount } from '@/lib/supabase'
import { SuggestName } from './suggest-name'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export default async function ReviewDraw({ params, searchParams }: {
  params: Promise<{ exchange: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const organizer = await requireOrganizerAccount()
  const owner = organizer.id
  const { exchange } = await params
  if (!isToken(exchange)) notFound()
  const result = await database()?.rpc('santa_review_exclusions', { owner, exchange })
  if (result?.error) throw new Error('Could not load draw review')
  const data = result?.data
  if (!data) notFound()
  const { notice } = await searchParams
  const names = new Map(data.roster.map(({ id, name }) => [id, name]))
  const pending = data.requests.filter((request) => !request.skipped && !request.target_id && request.candidates.length !== 1)
  return (
    <>
      <SiteHeader organizer={organizer.user_metadata} />
      <main className="wishlist-page draw-review">
        <p className="exchange-label">{data.name}</p>
        <h1>Review draw exclusions</h1>
        <p className="settings-intro">Resolve unclear requests before drawing names. You can also add your own exclusions.</p>
        {notice === 'unresolved' && <p className="notice notice-error" role="alert">Match or skip each pending request before drawing.</p>}
        {notice === 'impossible' && <p className="notice notice-error" role="alert">
          These exclusions make a draw impossible. The exchange is still open. Review the requests or wait for more Gift Givers to join.
        </p>}
        {notice === 'error' && <p className="notice notice-error" role="alert">That change couldn’t be saved. Check your selections.</p>}
        {!data.requests.length && <p>No exclusions have been requested.</p>}
        {data.requests.map((request) => {
          const automatic = request.candidates.length === 1 ? request.candidates[0] : null
          const match = request.target_id ?? automatic
          const candidates = request.target_id || request.candidates.length < 2 ? data.roster
            : data.roster.filter(({ id }) => request.candidates.includes(id))
          return (
            <section className="panel settings-panel draw-review-card" key={request.id}>
              <h2>{request.skipped ? 'Request skipped' : match ? 'Matched names' : request.candidates.length > 1
                ? `Choose the right ${request.name}` : `${request.name} hasn’t been matched`}</h2>
              <p>{names.get(request.giver_id)} entered “{request.name}”.</p>
              {match && !request.skipped && <p>{names.get(match)} · {request.mutual
                ? 'This exclusion applies both ways.' : 'This exclusion applies in the requesting giver’s direction.'}</p>}
              {request.candidates.length > 1 && !match && !request.skipped && <small>Multiple Gift Givers match this name.</small>}
              {!request.skipped && <>
                {!match && !request.candidates.length && Boolean(process.env.OPENAI_API_KEY) &&
                  <SuggestName exchange={exchange} request={request.id} />}
                <form action={resolveDrawExclusion.bind(null, exchange, request.id)}>
                  <label>Match to a Gift Giver
                    <select name="target" defaultValue={match ?? ''}>
                      <option value="">Choose a Gift Giver</option>
                      {candidates.filter(({ id }) => id !== request.giver_id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                  <div className="wishlist-edit-actions">
                    <button className="secondary" name="intent" value="skip">Skip request</button>
                    <button name="intent" value="confirm">Confirm match</button>
                  </div>
                </form>
              </>}
              {request.skipped && <form action={resolveDrawExclusion.bind(null, exchange, request.id)}>
                <button className="secondary" name="intent" value="reopen">Review again</button>
              </form>}
            </section>
          )
        })}
        {data.roster.length > 1 && <form className="panel settings-panel draw-review-card" action={addOrganizerExclusion.bind(null, exchange)}>
          <h2>Add organizer exclusion</h2>
          <label>Gift Giver<select name="giver" required defaultValue=""><option value="">Choose a Gift Giver</option>
            {data.roster.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Shouldn’t draw<select name="target" required defaultValue=""><option value="">Choose a Gift Giver</option>
            {data.roster.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label className="settings-check"><input type="checkbox" name="mutual" />Apply both ways</label>
          <button className="secondary">Add exclusion</button>
        </form>}
        <form className="draw-form" action={drawExchange}>
          <p>Drawing names closes the invitation.</p>
          <input type="hidden" name="exchange" value={exchange} />
          <button disabled={pending.length > 0 || data.count < 2}>Draw names</button>
        </form>
        <Link className="settings-back" href="/organizer">Back to your exchanges</Link>
      </main>
    </>
  )
}
