import { timingSafeEqual } from 'node:crypto'
import { dispatchAssignments, refreshTelnyxStatuses } from '@/lib/sms'

export const maxDuration = 60

export async function GET(request: Request) {
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  const secret = process.env.CRON_SECRET
  const expected = Buffer.from(`Bearer ${secret}`)
  const headers = { 'Cache-Control': 'private, no-store' }
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 401, headers })
  }
  const results = await Promise.allSettled([dispatchAssignments(null), refreshTelnyxStatuses()])
  return new Response(null, { status: results.some(({ status }) => status === 'rejected') ? 503 : 204, headers })
}
