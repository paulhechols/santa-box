import type { NextRequest } from 'next/server'
import { rememberedExchangeToken } from '@/lib/remembered-exchange'

export async function GET(request: NextRequest) {
  const token = await rememberedExchangeToken()
  const edit = request.nextUrl.searchParams.get('view') === 'wishlist'
  const path = token ? `/wishlist/${token}${edit ? '/edit' : ''}` : '/'
  return new Response(null, {
    status: 303,
    headers: { Location: path, 'Cache-Control': 'private, no-store' },
  })
}
