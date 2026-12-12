'use server'

import { setTimeout as wait } from 'node:timers/promises'
import { wishlistLimit } from '@/lib/wishlist-links'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { appUrl, authClient, database, isToken, requireOrganizer, requireOrganizerAccount } from '@/lib/supabase'
import { dispatchAssignments, exchangeEmailSettings, sendExchangeEmail } from '@/lib/email'
import { normalizeEmail, parseInvitationRecipients } from '@/lib/email-address'
import { exchangeDetailsText } from '@/lib/exchange-details'
import { dispatchExchangeUpdates } from '@/lib/exchange-updates'
import { readGuestExclusions } from '@/lib/draw-exclusions'
import { suggestExclusionName } from '@/lib/exclusion-suggestions'
import { invitationContent, invitationFooter } from '@/lib/invitation-content'
import { exchangeEmailContent } from '@/lib/exchange-email-content'
import { normalizeExchangeDate, normalizeExchangeTime } from '@/lib/exchange-schedule'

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

function readExchangeDetails(form: FormData) {
  const name = readField(form, 'name')
  const budget = readField(form, 'budget')
  const date = readField(form, 'date')
  const rawTime = readField(form, 'time')
  const day = normalizeExchangeDate(date)
  const time = normalizeExchangeTime(rawTime)
  const zone = readField(form, 'zone') || null
  const venue = readField(form, 'location') || null
  const notes = readField(form, 'notes') || null
  if (!name || name.length > 100 || (budget && (!/^\d{1,6}(\.\d{1,2})?$/.test(budget) || Number(budget) > 100_000)) ||
      (venue?.length ?? 0) > 300 || (notes?.length ?? 0) > 2000 ||
      (date && !day) || (rawTime && !time)) return null
  return {
    exchange_name: name, budget: budget ? Math.round(Number(budget) * 100) : null,
    day, local_time: time, zone, venue, message: notes,
  }
}

export async function createExchange(form: FormData) {
  const owner = await requireOrganizer()
  const details = readExchangeDetails(form)
  if (!details) return 'Check your exchange details and try again.'
  const digest = form.get('digest') === 'on'
  const scheduled = form.get('schedule_reminder') === 'on'
  const reminder = scheduled ? normalizeExchangeDate(readField(form, 'reminder')) : null
  if (scheduled && !reminder) return 'Choose a valid date for the automatic reminder.'
  if ((digest || reminder) && !details.zone) return 'Enter a time zone for email updates and reminders.'
  const result = await database()?.rpc('santa_create_configured_exchange', { owner, ...details, digest, reminder })
  if (!result?.data || result.error) return 'The exchange couldn’t be created. Check the details and try again.'
  redirect(`/organizer/${result.data}/created`)
}

export async function drawExchange(form: FormData) {
  const owner = await requireOrganizer()
  const exchange = readField(form, 'exchange')
  if (!isToken(exchange)) redirect('/organizer?notice=error')
  const db = database()
  if (!db) redirect('/organizer?notice=setup')
  const { data, error } = await db.rpc('santa_draw', { owner, exchange })
  if (data === 'unresolved' || data === 'impossible') redirect(`/organizer/${exchange}/review?notice=${data}`)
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
  const exclusions = readGuestExclusions(form)
  if (!exclusions) redirect(`${path}?notice=exclusions`)
  const { data, error } = await db.rpc('santa_join_with_exclusions', {
    invite_token: invite, guest_name: name, guest_wishlist: wishlist, email, ...exclusions,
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
    const details = await db.rpc('santa_exchange_details', { invite_token: data.invite_token })
      .abortSignal(AbortSignal.timeout(4000))
    const exchangeName = details?.data?.exchange_name ?? 'a Santa Box exchange'
    const content = invitationContent(link, profile, exchangeDetailsText(details?.data))
    const { state } = await sendExchangeEmail(settings, {
      email: recipient,
      subject: `You’re invited to ${exchangeName}`,
      text: content.text,
      html: exchangeEmailContent({ name: exchangeName, paragraphs: ['Join the gift exchange with your name and email. Add gift ideas to your wishlist if you’d like.'],
        details: details?.data, cta: 'Join gift exchange', url: link, footer: invitationFooter(profile) }),
      idempotencyKey: `santa-box-invitation/${data.reservation}`,
    })

    if (state === 'accepted') {
      const recorded = await db.rpc('santa_accept_invitation', { owner, reservation: data.reservation })
        .abortSignal(AbortSignal.timeout(4000))
      if (recorded.data && !recorded.error) submitted += 1
      else addIssue('unknown')
    }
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

export async function editWishlist(token: string, wishlist: string) {
  if (!isToken(token)) return { error: 'This private wishlist link is unavailable.' }
  if (typeof wishlist !== 'string' || wishlist.length > wishlistLimit) {
    return { error: 'Use up to 2,000 characters for the whole wishlist.' }
  }
  const result = await database()?.rpc('santa_edit_wishlist', { guest_token: token, new_wishlist: wishlist })
  if (!result || result.error) return { error: 'Your wishlist couldn’t be saved. Please try again.' }
  if (!result.data) return { error: 'This private wishlist link is unavailable.' }
  return { error: null }
}

export async function saveExchangeDetails(exchange: string, form: FormData) {
  const owner = await requireOrganizer()
  if (!isToken(exchange)) redirect('/organizer')
  const path = `/organizer/${exchange}/settings`
  const details = readExchangeDetails(form)
  if (!details) redirect(`${path}?notice=details-error`)
  const result = await database()?.rpc('santa_save_details', { owner, exchange, ...details })
  redirect(`${path}?notice=${result?.data && !result.error ? 'saved' : details.zone ? 'details-error' : 'details-no-zone'}`)
}

export async function saveEmailPreferences(exchange: string, form: FormData) {
  const owner = await requireOrganizer()
  if (!isToken(exchange)) redirect('/organizer')
  const path = `/organizer/${exchange}/settings`
  const rawReminder = readField(form, 'reminder')
  const reminder = normalizeExchangeDate(rawReminder)
  if (rawReminder && !reminder) redirect(`${path}?notice=reminder-error`)
  const result = await database()?.rpc('santa_save_email_preferences', {
    owner, exchange, digest: form.get('digest') === 'on', reminder,
  })
  redirect(`${path}?notice=${result?.data && !result.error ? 'saved' : 'email-error'}`)
}

export async function saveGuestExclusions(token: string, form: FormData) {
  if (!isToken(token)) redirect('/')
  const exclusions = readGuestExclusions(form)
  const path = `/wishlist/${token}/exclusions`
  if (!exclusions) redirect(`${path}?notice=error`)
  const result = await database()?.rpc('santa_save_guest_exclusions', { guest_token: token, ...exclusions })
  if (!result || result.error) redirect(`${path}?notice=error`)
  if (!result.data) redirect(`/wishlist/${token}`)
  redirect(`${path}?notice=saved`)
}

export async function resolveDrawExclusion(exchange: string, request: string, form: FormData) {
  const owner = await requireOrganizer()
  if (!isToken(exchange)) redirect('/organizer')
  const path = `/organizer/${exchange}/review`
  const intent = readField(form, 'intent')
  const target = intent === 'confirm' ? readField(form, 'target') : null
  if (!isToken(request) || !['confirm', 'skip', 'reopen'].includes(intent) || (target !== null && !isToken(target))) {
    redirect(`${path}?notice=error`)
  }
  const result = await database()?.rpc('santa_resolve_exclusion', { owner, exchange, request, target, skip: intent === 'skip' })
  redirect(result?.data && !result.error ? path : `${path}?notice=error`)
}

export async function addOrganizerExclusion(exchange: string, form: FormData) {
  const owner = await requireOrganizer()
  if (!isToken(exchange)) redirect('/organizer')
  const path = `/organizer/${exchange}/review`
  const giver = readField(form, 'giver')
  const target = readField(form, 'target')
  if (!isToken(giver) || !isToken(target) || giver === target) redirect(`${path}?notice=add-exclusion-error`)
  const result = await database()?.rpc('santa_add_organizer_exclusion', {
    owner, exchange, giver, target, both_ways: form.get('mutual') === 'on',
  })
  redirect(result?.data && !result.error ? path : `${path}?notice=add-exclusion-error`)
}

export async function suggestDrawExclusion(exchange: string, request: string): Promise<{ name?: string; message?: string }> {
  const owner = await requireOrganizer()
  if (!isToken(exchange) || !isToken(request)) return { message: 'This request is unavailable.' }
  const result = await database()?.rpc('santa_review_exclusions', { owner, exchange })
  const review = result?.data
  const item = review?.requests.find(({ id }) => id === request)
  if (!review || !item || item.skipped || item.target_id || item.candidates.length) {
    return { message: 'Refresh the draw review for the current matches.' }
  }
  try {
    const suggestion = await suggestExclusionName(item.name, review.roster.filter(({ id }) => id !== item.giver_id))
    return suggestion ? { name: suggestion.name } : { message: 'No clear suggestion. Choose a Gift Giver or skip this request.' }
  } catch {
    return { message: 'Suggestions are temporarily unavailable. You can still choose a Gift Giver.' }
  }
}

export async function sendPendingReminders(exchange: string) {
  const owner = await requireOrganizer()
  const settings = exchangeEmailSettings()
  if (!isToken(exchange) || !settings) redirect('/organizer?notice=email-unavailable')
  const result = await database()?.rpc('santa_queue_reminders', { owner, exchange, only_email: settings.onlyEmail })
  if (!result || result.error || result.data === null || result.data < 0) redirect('/organizer?notice=email-unavailable')
  if (result.data === 0) redirect('/organizer?notice=no-reminders')
  after(async () => {
    try { await dispatchExchangeUpdates(exchange) }
    catch { console.error('Could not process queued invitation reminders') }
  })
  redirect('/organizer?notice=reminders-queued')
}

export async function resendAssignmentEmails(exchange: string) {
  const owner = await requireOrganizer()
  const settings = exchangeEmailSettings()
  if (!isToken(exchange) || !settings) redirect('/organizer?notice=email-unavailable')
  const result = await database()?.rpc('santa_request_assignment_resend', { owner, exchange, only_email: settings.onlyEmail })
  if (result?.data === -2) redirect('/organizer?notice=resend-limited')
  if (!result || result.error || result.data === null || result.data < 0) redirect('/organizer?notice=email-unavailable')
  if (result.data === 0) redirect('/organizer?notice=no-resends')
  after(async () => {
    try { await dispatchAssignments(exchange) }
    catch { console.error('Could not process queued assignment resends') }
  })
  redirect('/organizer?notice=resends-queued')
}
