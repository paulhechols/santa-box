import { timingSafeEqual } from 'node:crypto'
import { dispatchExchangeUpdates } from '@/lib/exchange-updates'
import { dispatchAssignments } from '@/lib/email'

export const maxDuration = 60

export async function GET(request: Request) {
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  const secret = process.env.CRON_SECRET
  const expected = Buffer.from(`Bearer ${secret}`)
  const headers = { 'Cache-Control': 'private, no-store' }
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 401, headers })
  }
  try {
    let failed = false
    await dispatchAssignments(null, 23_000).catch(() => { failed = true })
    await dispatchExchangeUpdates(null, 23_000).catch(() => { failed = true })
    return new Response(null, { status: failed ? 503 : 204, headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
