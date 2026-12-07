export type GuestExclusions = { name: string; partner: string; others: string[] }
export type ReviewExclusion = {
  id: string
  giver_id: string
  name: string
  mutual: boolean
  target_id: string | null
  skipped: boolean
  organizer_added: boolean
  candidates: string[]
}
export type ReviewRoster = {
  name: string
  count: number
  roster: { id: string; name: string }[]
  requests: ReviewExclusion[]
}

export function readGuestExclusions(form: FormData) {
  const partner = String(form.get('partner') ?? '').trim()
  const others = String(form.get('other_exclusions') ?? '').split(/\r?\n/).map((name) => name.trim()).filter(Boolean)
  if (partner.length > 80 || others.length > 10 || others.some((name) => name.length > 80)) return null
  return { partner: partner || null, others }
}
