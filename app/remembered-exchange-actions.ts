'use server'

import { cookies } from 'next/headers'
import { database, isToken } from '@/lib/supabase'
import { rememberedExchangeCookie, rememberedExchangeCookieOptions } from '@/lib/remembered-exchange'

export async function rememberExchange(token: string): Promise<'saved' | 'error'> {
  if (typeof token !== 'string' || !isToken(token)) return 'error'

  const result = await database()?.rpc('santa_wishlist', { guest_token: token }).maybeSingle()
  if (!result?.data || result.error) return 'error'

  const store = await cookies()
  store.set(rememberedExchangeCookie, token, rememberedExchangeCookieOptions)
  return 'saved'
}

export async function forgetExchange() {
  const store = await cookies()
  store.set(rememberedExchangeCookie, '', { ...rememberedExchangeCookieOptions, maxAge: 0 })
}
