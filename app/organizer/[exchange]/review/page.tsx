import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/app/site-header'
import { addOrganizerExclusion, drawExchange, resolveDrawExclusion } from '@/app/actions'
import { database, isToken, requireOrganizerAccount } from '@/lib/supabase'
import { MatchFields } from './match-fields'
import { SuggestName } from './suggest-name'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export default async function ReviewDraw({ params, searchParams }: {
  params: Promise<{ exchange: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  const organizer = await requireOrganizerAccount()
  const { exchange } = await params
  if (!isToken(exchange)) notFound()
  const result = await database()?.rpc('santa_review_exclusions', { owner: organizer.id, exchange })
  if (result?.error) throw new Error('Could not load draw review')
  const data = result?.data
  if (!data) notFound()

  const { notice } = await searchParams
  const { roster } = data
  const names = new Map(roster.map(({ id, name }) => [id, name]))
  const requests = data.requests.map((request) => ({
    ...request,
    match: request.target_id ?? (request.candidates.length === 1 ? request.candidates[0] : null),
    giver: names.get(request.giver_id),
  }))
  const pending = requests.filter((request) => !request.skipped && !request.match)
  const handled = requests.filter((request) => !request.skipped && request.match)
  const skipped = requests.filter((request) => request.skipped)
  const canDraw = pending.length === 0 && data.count >= 2

  function renderPicker(request: (typeof requests)[number]) {
    const ambiguous = !request.match && request.candidates.length > 1
    const eligible = roster.filter(({ id }) =>
      id !== request.giver_id && (!ambiguous || request.candidates.includes(id)))
    return (
      <div className="draw-review-picker">
        {!request.match && request.candidates.length === 0 && Boolean(process.env.OPENAI_API_KEY) &&
          <SuggestName exchange={exchange} request={request.id} />}
        <form action={resolveDrawExclusion.bind(null, exchange, request.id)}>
          <MatchFields roster={eligible} initialTarget={request.match ?? ''}
            label={!request.match && request.giver ? `Which Gift Giver did ${request.giver} mean?` : 'Choose a Gift Giver'} />
        </form>
      </div>
    )
  }

  function renderSkip(request: (typeof requests)[number]) {
    return (
      <form className="draw-review-skip" action={resolveDrawExclusion.bind(null, exchange, request.id)}>
        <button className="draw-review-link" name="intent" value="skip" aria-describedby={`skip-${request.id}`}>Skip this exclusion</button>
        <small id={`skip-${request.id}`}>This request won’t be applied to the draw.</small>
      </form>
    )
  }

  return (
    <>
      <SiteHeader organizer={organizer.user_metadata} />
      <main className="wishlist-page draw-review">
        <Link className="draw-review-back" href="/organizer">Back to your exchanges</Link>
        <header className="draw-review-heading">
          <p className="exchange-label">{data.name}</p>
          <h1>Check before drawing names</h1>
          {pending.length > 0 && <p className="draw-review-count">{pending.length} {pending.length === 1 ? 'name needs' : 'names need'} your review</p>}
        </header>
        {notice === 'unresolved' && <p className="notice notice-error" role="alert">Choose a person or skip each request that needs review.</p>}
        {notice === 'impossible' && <p className="notice notice-error" role="alert">
          These exclusions make a draw impossible. The exchange is still open. Review the requests or wait for more Gift Givers to join.
        </p>}
        {notice === 'error' && <p className="notice notice-error" role="alert">That change couldn’t be saved. Check your selections.</p>}
        {notice === 'add-exclusion-error' && <p className="notice notice-error" role="alert">That exclusion couldn’t be added. Check your selections.</p>}

        {pending.map((request) => (
          <section className="panel draw-review-card" key={request.id} aria-labelledby={`request-${request.id}`}>
            <h2 id={`request-${request.id}`}>{request.name}</h2>
            <p>{request.giver ?? 'A Gift Giver'} {request.mutual
              ? `asked that they and ${request.name} don’t draw each other.`
              : `asked not to draw ${request.name}.`}{' '}
              {request.candidates.length > 1
                ? 'More than one Gift Giver matches this name.'
                : 'We couldn’t find that name among the Gift Givers who joined.'}</p>
            <details className="draw-review-choose">
              <summary className="button-link">Choose a person</summary>
              {renderPicker(request)}
            </details>
            {renderSkip(request)}
            {request.candidates.length === 0 && <small className="draw-review-wait">Still waiting for someone to join? Go back to your exchanges and draw later.</small>}
          </section>
        ))}

        {canDraw && <section className="draw-review-ready">
          <h2>{notice === 'impossible' ? 'Try drawing again' : 'You’re ready to draw'}</h2>
          <p>Drawing closes the invitation. Santa Box sends private assignment links by email.</p>
          <form action={drawExchange}>
            <input type="hidden" name="exchange" value={exchange} />
            <button type="submit">Draw names</button>
          </form>
        </section>}
        {data.count < 2 && <p className="notice">At least two Gift Givers need to join before you can draw names.</p>}

        {handled.length > 0 && <section className="panel draw-review-card draw-review-handled">
          <h2>Already handled</h2>
          {handled.map((request) => {
            const giver = request.giver ?? 'The requesting Gift Giver'
            const target = names.get(request.match ?? '') ?? request.name
            return (
              <details className="draw-review-edit" key={request.id}>
                <summary>
                  <strong>{request.mutual ? `${giver} and ${target} won’t draw each other.` : `${giver} won’t draw ${target}.`}</strong>
                  <span>Edit</span>
                </summary>
                {renderPicker(request)}
                {renderSkip(request)}
              </details>
            )
          })}
        </section>}

        {skipped.map((request) => (
          <div className="panel draw-review-skipped" key={request.id}>
            <div><strong>{request.name}</strong><small>Exclusion skipped</small></div>
            <form action={resolveDrawExclusion.bind(null, exchange, request.id)}>
              <button className="draw-review-link" name="intent" value="reopen" aria-label={`Undo skipping ${request.name}`}>Undo</button>
            </form>
          </div>
        ))}

        {data.roster.length > 1 && <details className="draw-review-add" open={notice === 'add-exclusion-error' || undefined}>
          <summary className="draw-review-link">Add an exclusion</summary>
          <form className="panel draw-review-card" action={addOrganizerExclusion.bind(null, exchange)}>
            <label>Gift Giver<select name="giver" required defaultValue=""><option value="">Choose a Gift Giver</option>
              {data.roster.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>Shouldn’t draw<select name="target" required defaultValue=""><option value="">Choose a Gift Giver</option>
              {data.roster.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label className="settings-check"><input type="checkbox" name="mutual" />Apply both ways</label>
            <button className="secondary">Add exclusion</button>
          </form>
        </details>}
      </main>
    </>
  )
}
