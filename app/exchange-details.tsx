import { exchangeDetailLines, type ExchangeDetails as Details } from '@/lib/exchange-details'

export function ExchangeDetails({ details }: { details?: Details | null }) {
  const lines = exchangeDetailLines(details)
  if (!lines.length) return null
  return (
    <section className="exchange-details">
      <h2>Gift Exchange details</h2>
      {lines.map(({ label, value, url }) => (
        <p key={label} className={label === 'Gift budget' ? 'exchange-budget' : undefined}>
          {label === 'Gift budget' && <strong>Gift budget: </strong>}
          {url ? <a href={url} rel="noreferrer">{value}</a> : value}
        </p>
      ))}
    </section>
  )
}
