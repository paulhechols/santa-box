import { database, isToken } from '@/lib/supabase'
import { maxWishlistPreviews, productPageUrl, wishlistLimit } from '@/lib/wishlist-links'
import { readProductPreview } from '@/lib/wishlist-previews'

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!isToken(token)) return new Response(null, { status: 404 })
  const body: unknown = await request.json().catch(() => null)
  if (!Array.isArray(body) || body.length > maxWishlistPreviews ||
      body.some((href) => typeof href !== 'string' || href.length > wishlistLimit)) {
    return new Response(null, { status: 400 })
  }
  const result = await database()?.rpc('santa_own_wishlist', { guest_token: token }).maybeSingle()
  if (!result?.data || result.error) return new Response(null, { status: 404 })

  const previews = await Promise.all(body.map(async (href: string) => {
    const url = productPageUrl(href)
    return [href, url ? await readProductPreview(url) : null] as const
  }))
  return Response.json(Object.fromEntries(previews), { headers: { 'Cache-Control': 'private, no-store' } })
}
