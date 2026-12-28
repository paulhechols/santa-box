import type { NextRequest } from 'next/server'
import { rememberedExchangeToken } from '@/lib/remembered-exchange'
import { database } from '@/lib/supabase'

export async function GET(request: NextRequest) {
  const token = await rememberedExchangeToken()
  const edit = request.nextUrl.searchParams.get('view') === 'wishlist'
  const exchange = token ? await database()?.rpc('santa_wishlist', { guest_token: token }).select('exchange_name').maybeSingle() : null
  const path = token && exchange?.data ? `/wishlist/${token}${edit ? '/edit' : ''}` : '/find-exchange'
  return new Response(null, {
    status: 303,
    headers: { Location: path, 'Cache-Control': 'private, no-store' },
  })
}
