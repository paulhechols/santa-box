export const isPhone = (value: string) => /^\+[1-9]\d{7,14}$/.test(value)

export function normalizeGuestPhone(value: string) {
  const compact = value.replace(/[().\s-]/g, '')
  if (/^\d{10}$/.test(compact)) return `+1${compact}`
  if (/^1\d{10}$/.test(compact)) return `+${compact}`
  return isPhone(compact) ? compact : null
}
