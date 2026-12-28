import 'server-only'
import { setTimeout } from 'node:timers/promises'
import { exchangeEmailSettings, sendExchangeEmail } from './email'
import { exchangeEmailContent } from './exchange-email-content'
import { exchangeDetailsText } from './exchange-details'
import { appUrl, database } from './supabase'

export async function dispatchExchangeUpdates(exchange: string | null, budgetMs = 45_000) {
  const settings = exchangeEmailSettings()
  if (!settings) return
  const db = database()
  if (!db) throw new Error('Exchange email storage is not configured')
  if (exchange === null) {
    const result = await db.rpc('santa_queue_due_updates', { only_email: settings.onlyEmail })
    if (result.error) throw new Error('Could not queue scheduled updates')
  }
  const deadline = Date.now() + budgetMs
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc('santa_claim_update', { exchange, only_email: settings.onlyEmail }).maybeSingle()
    if (error) throw new Error('Could not claim an exchange email')
    if (!data) return

    const reminder = data.kind === 'reminder'
    const url = new URL(reminder ? `/join/${data.invite}` : '/organizer', appUrl()).href
    const details = data.details
    const paragraphs = reminder ? ['Your invitation is still open. Join the exchange to take part in the draw.'] : [
      `Joined (${data.joined.length})\n${data.joined.join('\n') || 'No one has joined yet.'}`,
      `Pending Santa Box invitations (${data.pending.length})\n${data.pending.join('\n') || 'No pending invitations.'}`,
      'Manage these emails in your Gift Exchange settings.',
    ]
    const text = [data.exchange_name, ...paragraphs, url].join('\n\n') + exchangeDetailsText(details)

    const eligible = await db.rpc('santa_recheck_update', { job: data.id })
    if (eligible.error) throw new Error('Could not recheck the email recipient')
    const state = eligible.data ? (await sendExchangeEmail(settings, {
      email: data.email,
      subject: reminder ? `Reminder to join ${data.exchange_name}` : `Santa Box update for ${data.exchange_name}`,
      text,
      html: exchangeEmailContent({ name: data.exchange_name, paragraphs, details,
        cta: reminder ? 'Join gift exchange' : 'View exchange', url }),
      idempotencyKey: `santa-box-exchange-update/${data.id}`,
    })).state : 'cancelled'
    const finished = await db.rpc('santa_finish_update', { job: data.id, result: state })
    if (finished.error) throw new Error('Could not record the exchange email status')
    if (state === 'queued') return
    await setTimeout(650)
  }
}
