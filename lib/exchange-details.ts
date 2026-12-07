export type ExchangeDetails = {
  exchange_name?: string
  budget_cents?: number
  event_date?: string
  event_time?: string
  time_zone?: string
  location?: string
  notes?: string
}

export type ExchangeSettings = ExchangeDetails & {
  name: string
  daily_digest: boolean
  reminder_on: string | null
  drawn_at: string | null
}

export function exchangeDetailLines(details: ExchangeDetails | null | undefined) {
  if (!details) return []
  const lines: { label: string; value: string; url?: string }[] = []
  if (details.budget_cents !== undefined) {
    const formatted = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 })
      .format(details.budget_cents / 100)
    lines.push({ label: 'Gift budget', value: formatted + ' per person' })
  }
  const date = details.event_date
    ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(details.event_date + 'T00:00:00Z'))
    : ''
  const time = details.event_time
    ? new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' })
        .format(new Date('2000-01-01T' + details.event_time.slice(0, 5) + ':00Z'))
    : ''
  const when = [date && time ? date + ' at ' + time : date || time, time && details.time_zone].filter(Boolean).join(' · ')
  if (when) lines.push({ label: 'When', value: when })
  if (details.location) {
    const parsed = URL.parse(details.location)
    const url = parsed?.protocol === 'https:' || parsed?.protocol === 'http:' ? parsed.href : undefined
    lines.push({ label: 'Location', value: details.location, url })
  }
  if (details.notes) lines.push({ label: 'Notes', value: details.notes })
  return lines
}

export function exchangeDetailsText(details: ExchangeDetails | null | undefined) {
  const lines = exchangeDetailLines(details)
  return lines.length ? '\n\nGift Exchange details\n' + lines.map(({ label, value }) => `${label}: ${value}`).join('\n') : ''
}
