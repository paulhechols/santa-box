export const defaultExchangeTimeZone = 'America/Chicago'

export function normalizeExchangeDate(value: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const typed = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value)
  const parts = iso ? iso.slice(1) : typed && [typed[3], typed[1], typed[2]]
  if (!parts) return null
  const [year, month, day] = parts
  if (year.length === 4 && Number(year) < 1000) return null
  const date = [year.length === 2 ? '20' + year : year, month.padStart(2, '0'), day.padStart(2, '0')].join('-')
  const parsed = new Date(date + 'T00:00:00Z')
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date ? date : null
}

export function normalizeExchangeTime(value: string) {
  const clock = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)$/i.exec(value)
  if (clock) {
    const hour = Number(clock[1])
    if (hour < 1 || hour > 12) return null
    const hour24 = hour % 12 + (clock[3].toLowerCase() === 'pm' ? 12 : 0)
    return String(hour24).padStart(2, '0') + ':' + (clock[2] ?? '00')
  }
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null
}

export function displayExchangeDate(iso: string) {
  const [year, month, day] = iso.split('-')
  return `${month}/${day}/${year}`
}

export function displayExchangeTime(iso: string) {
  const [hour, minute] = iso.split(':')
  const hour24 = Number(hour)
  return `${hour24 % 12 || 12}:${minute} ${hour24 < 12 ? 'AM' : 'PM'}`
}
