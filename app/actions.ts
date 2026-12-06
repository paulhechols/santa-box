'use server'

import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { appUrl, authClient, database, isToken, requireOrganizer, requireOrganizerAccount } from '@/lib/supabase'
import { dispatchAssignments, exchangeEmailSettings, sendExchangeEmail } from '@/lib/email'
import { normalizeEmail } from '@/lib/email-address'
import { invitationContent } from '@/lib/invitation-content'

function readField(form: FormData, field: string) {
  const value = form.get(field)
  return typeof value === 'string' ? value.trim() : ''
}

export async function signIn() {
  const auth = await authClient()
  if (!auth) redirect('/auth/sign-in?notice=setup')
  const { data, error } = await auth.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: new URL('/auth/callback', appUrl()).href },
  })
  if (error || !data.url) redirect('/auth/sign-in?notice=auth')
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
  const email = normalizeEmail(readField(form, 'email'))
  if (!name || name.length > 80 || wishlist.length > 2000) redirect(`${path}?notice=details`)
  if (!email) {
    redirect(`${path}?notice=email`)
  }
  const db = database()
  if (!db) redirect(`${path}?notice=setup`)
  const { data, error } = await db.rpc('santa_join_email', {
    invite_token: invite, guest_name: name, guest_wishlist: wishlist, email,
  })
  if (error?.code === '23505') redirect(`${path}?notice=duplicate`)
  if (error) redirect(`${path}?notice=error`)
  if (!data) redirect(`${path}?notice=closed`)
  redirect(`/wishlist/${data}`)
}

export async function emailInvitation(exchange: string, form: FormData) {
  const { id: owner, user_metadata: profile } = await requireOrganizerAccount()
  const recipient = normalizeEmail(readField(form, 'recipient'))
  if (!isToken(exchange) || !recipient) redirect('/organizer?notice=invite-address')
  const db = database()
  const settings = exchangeEmailSettings()
  if (!db || !settings) redirect('/organizer?notice=invite-unavailable')
  if (settings.onlyEmail && settings.onlyEmail !== recipient) redirect('/organizer?notice=invite-unavailable')
  const { data, error } = await db.rpc('santa_reserve_invite_email', { owner, exchange, recipient }).single()
  if (error || !data) redirect('/organizer?notice=invite-failed')
  if (data.status !== 'ok') redirect(`/organizer?notice=invite-${data.status}`)
  if (!data.reservation || !data.invite_token) redirect('/organizer?notice=invite-failed')
  const link = new URL(`/join/${data.invite_token}`, appUrl()).href
  const { state } = await sendExchangeEmail(settings, {
    email: recipient,
    subject: 'You’re invited to a Santa Box exchange',
    ...invitationContent(link, profile),
    idempotencyKey: `santa-box-invitation/${data.reservation}`,
  })
  if (state === 'accepted') redirect('/organizer?notice=invite-accepted')
  if (state === 'unknown') redirect('/organizer?notice=invite-unknown')
  await db.rpc('santa_release_invite_email', { owner, reservation: data.reservation })
  redirect('/organizer?notice=invite-failed')
}

export async function deleteExchange(exchange: string) {
  const owner = await requireOrganizer()
  if (!isToken(exchange)) redirect('/organizer?notice=delete-missing')
  const db = database()
  if (!db) redirect('/organizer?notice=delete-failed')
  const { data, error } = await db.rpc('santa_delete_exchange', { owner, exchange })
  if (error) redirect('/organizer?notice=delete-failed')
  redirect(data ? '/organizer?notice=deleted' : '/organizer?notice=delete-missing')
}

export async function renameExchange(exchange: string, form: FormData) {
  const owner = await requireOrganizer()
  if (!isToken(exchange)) redirect('/organizer?notice=rename-missing')
  const name = readField(form, 'name')
  if (!name || name.length > 100) redirect('/organizer?notice=name')
  const db = database()
  if (!db) redirect('/organizer?notice=rename-failed')
  const { data, error } = await db.rpc('santa_rename_exchange', { owner, exchange, exchange_name: name })
  if (error) redirect('/organizer?notice=rename-failed')
  redirect(data ? '/organizer?notice=renamed' : '/organizer?notice=rename-missing')
}
