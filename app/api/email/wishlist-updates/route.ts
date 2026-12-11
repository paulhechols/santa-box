import { timingSafeEqual } from 'node:crypto'
import { dispatchWishlistUpdates } from '@/lib/wishlist-update-emails'

export const maxDuration = 60

export async function POST(request: Request) {
  const secret = process.env.WISHLIST_EMAIL_CRON_SECRET
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  const headers = { 'Cache-Control': 'private, no-store' }
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 401, headers })
  }
  try {
    await dispatchWishlistUpdates()
    return new Response(null, { status: 204, headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
