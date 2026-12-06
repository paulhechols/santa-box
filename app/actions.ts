'use server'

import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { appUrl, authClient, database, isToken, requireOrganizer } from '@/lib/supabase'
import { normalizeGuestPhone } from '@/lib/phone'
import { dispatchAssignments } from '@/lib/sms'

function readField(form: FormData, field: string) {
  const value = form.get(field)
  return typeof value === 'string' ? value.trim() : ''
}

export async function signIn() {
  const auth = await authClient()
  if (!auth) redirect('/?notice=setup')
  const { data, error } = await auth.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: new URL('/auth/callback', appUrl()).href },
  })
  if (error || !data.url) redirect('/?notice=auth')
  redirect(data.url)
}

export async function signOut() {
  const auth = await authClient()
  const { error } = await auth?.auth.signOut({ scope: 'local' }) ?? {}
  redirect(error ? '/organizer?notice=error' : '/')
}

export async function createExchange(form: FormData) {
  const owner = await requireOrganizer()
  const name = readField(form, 'name')
  if (!name || name.length > 100) redirect('/organizer?notice=name')
  const db = database()
  if (!db) redirect('/organizer?notice=setup')
  const { error } = await db.rpc('santa_create', { owner, exchange_name: name })
  redirect(error ? '/organizer?notice=error' : '/organizer')
}

export async function drawExchange(form: FormData) {
  const owner = await requireOrganizer()
  const exchange = readField(form, 'exchange')
  if (!isToken(exchange)) redirect('/organizer?notice=error')
  const db = database()
  if (!db) redirect('/organizer?notice=setup')
  const { data, error } = await db.rpc('santa_draw', { owner, exchange })
  if (data === 'too_few') redirect('/organizer?notice=too_few')
  if (error || (data !== 'ok' && data !== 'drawn')) redirect('/organizer?notice=error')
  after(async () => {
    try {
      await dispatchAssignments(exchange)
    } catch {
      console.error('Could not process queued assignment messages')
    }
  })
  redirect('/organizer?notice=drawn')
}

export async function joinExchange(invite: string, form: FormData) {
  if (!isToken(invite)) redirect('/')
  const path = `/join/${invite}`
  const name = readField(form, 'name')
  const wishlist = readField(form, 'wishlist')
  const wantsSms = form.get('sms') === 'on'
  const phone = wantsSms ? normalizeGuestPhone(readField(form, 'phone')) : null
  if (!name || name.length > 80 || wishlist.length > 2000) redirect(`${path}?notice=details`)
  if (wantsSms && !phone) redirect(`${path}?notice=phone`)
  const db = database()
  if (!db) redirect(`${path}?notice=setup`)
  const { data, error } = await db.rpc('santa_join', {
    invite_token: invite, guest_name: name, guest_wishlist: wishlist, phone,
  })
  if (error?.code === '23505') redirect(`${path}?notice=duplicate`)
  if (error) redirect(`${path}?notice=error`)
  if (!data) redirect(`${path}?notice=closed`)
  redirect(`/wishlist/${data}`)
}
