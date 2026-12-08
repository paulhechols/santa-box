import 'server-only'

import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Database } from './database.types'

export function appUrl() {
  return new URL(process.env.APP_URL ?? 'http://localhost:3000')
}

export async function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null

  const store = await cookies()
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        try {
          for (const { name, value, options } of updates) store.set(name, value, options)
        } catch (error) {
          // Organizer page renders get refreshed cookies from the proxy.
          if (!String(error).includes('Cookies can only be modified')) throw error
        }
      },
    },
  })
}

export async function currentOrganizerAccount() {
  const auth = await authClient()
  if (!auth) return null
  const { data: { user } } = await auth.auth.getUser()
  const verifiedOrganizer = user?.identities?.some(({ provider }) =>
    provider === 'google' || (provider === 'email' && Boolean(user.email_confirmed_at)),
  )
  return user && !user.is_anonymous && verifiedOrganizer ? user : null
}

export async function currentOrganizer() {
  return (await currentOrganizerAccount())?.id ?? null
}

export async function requireOrganizerAccount() {
  const user = await currentOrganizerAccount()
  if (!user) redirect('/auth/sign-in')
  return user
}

export async function requireOrganizer() {
  return (await requireOrganizerAccount()).id
}

export function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  return url && key ? createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  }) : null
}

export const isToken = (value: string) => /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
