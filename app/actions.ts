'use server'

import { setTimeout as wait } from 'node:timers/promises'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { appUrl, authClient, database, isToken, requireOrganizer, requireOrganizerAccount } from '@/lib/supabase'
import { dispatchAssignments, exchangeEmailSettings, sendExchangeEmail } from '@/lib/email'
import { normalizeEmail, parseInvitationRecipients } from '@/lib/email-address'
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

const attentionMessages = {
  duplicate: 'An invitation was already requested.',
  closed: 'The invitation is no longer open.',
  limited: 'The hourly limit was reached. Try again later or share the invitation link.',
  unavailable: 'Emailing is unavailable for this address. Share the invitation link instead.',
  unknown: 'Sending could not be confirmed. Check with the recipient before sharing the link.',
  failed: 'The invitation could not be sent. Try again or share the link.',
  later: 'The address was not submitted. Try again or share the link.',
}

type InvitationIssue = { recipient: string; message: string; retry: boolean }
export type InvitationResult = { submitted: number; issues: InvitationIssue[]; error?: string }

export async function emailInvitations(exchange: string, form: FormData): Promise<InvitationResult> {
  const { id: owner, user_metadata: profile } = await requireOrganizerAccount()
  const parsed = parseInvitationRecipients(readField(form, 'recipients'))
  if ('error' in parsed) return { submitted: 0, issues: [], error: parsed.error }
  if (!isToken(exchange)) return { submitted: 0, issues: [], error: 'Open an exchange to send invitations.' }
  const db = database()
  const settings = exchangeEmailSettings()
  if (!db || !settings) {
    return { submitted: 0, issues: [], error: 'Emailing is unavailable right now. Copy and share the invitation link.' }
  }

  const deadline = Date.now() + 40_000
  let submitted = 0
  let stop: 'closed' | 'limited' | 'later' | undefined
  const issues: InvitationIssue[] = []
  for (const recipient of parsed.recipients) {
    if (Date.now() >= deadline) stop ??= 'later'
    const addIssue = (status: keyof typeof attentionMessages, retry = false) => {
      issues.push({ recipient, message: attentionMessages[status], retry })
    }

    if (stop) {
      addIssue(stop, stop !== 'closed')
      continue
    }
    if (settings.onlyEmail && settings.onlyEmail !== recipient) {
      addIssue('unavailable')
      continue
    }

    const { data, error } = await db.rpc('santa_reserve_invite_email', { owner, exchange, recipient })
      .abortSignal(AbortSignal.timeout(4000)).single()
    if (error || !data) {
      addIssue('failed', true)
      continue
    }
    if (data.status === 'closed' || data.status === 'limited') {
      stop = data.status
      addIssue(stop, stop === 'limited')
      continue
    }
    if (data.status === 'duplicate') {
      addIssue('duplicate')
      continue
    }
    if (data.status !== 'ok' || !data.reservation || !data.invite_token) {
      addIssue('failed', true)
      continue
    }

    const link = new URL(`/join/${data.invite_token}`, appUrl()).href
    const { state } = await sendExchangeEmail(settings, {
      email: recipient,
      subject: 'You’re invited to a Santa Box exchange',
      ...invitationContent(link, profile),
      idempotencyKey: `santa-box-invitation/${data.reservation}`,
    })

    if (state === 'accepted') submitted += 1
    else if (state === 'unknown') addIssue('unknown')
    else {
      const release = await db.rpc('santa_release_invite_email', { owner, reservation: data.reservation })
        .abortSignal(AbortSignal.timeout(4000))
      if (release.error) addIssue('unknown')
      else addIssue('failed', true)
    }

    if (recipient !== parsed.recipients.at(-1)) await wait(650)
  }
  return { submitted, issues }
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

export async function editWishlist(token: string, form: FormData) {
  if (!isToken(token)) redirect('/')
  const path = `/wishlist/${token}/edit`
  const wishlist = form.get('wishlist')
  if (typeof wishlist !== 'string' || wishlist.length > 2000) redirect(`${path}?notice=limit`)
  const db = database()
  const result = await db?.rpc('santa_edit_wishlist', { guest_token: token, new_wishlist: wishlist })
  if (!result || result.error) redirect(`${path}?notice=error`)
  if (!result.data) redirect(`/wishlist/${token}`)
  redirect(`${path}?notice=saved`)
}
