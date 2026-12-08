import 'server-only'

import { cookies } from 'next/headers'
import { isToken } from './supabase'

const secure = process.env.NODE_ENV === 'production'
export const rememberedExchangeCookie = secure ? '__Host-santa-box-exchange' : 'santa-box-exchange'
export const rememberedExchangeCookieOptions = {
  httpOnly: true,
  secure,
  sameSite: 'lax',
  path: '/',
  maxAge: 30 * 24 * 60 * 60,
} as const

export async function rememberedExchangeToken() {
  const token = (await cookies()).get(rememberedExchangeCookie)?.value
  return token && isToken(token) ? token : undefined
}
