import 'server-only'

import { setTimeout } from 'node:timers/promises'
import { exchangeEmailContent } from './exchange-email-content'
import { exchangeDetailsText } from './exchange-details'
import type { DeliveryState } from './database.types'
import { appUrl, database } from './supabase'

export function exchangeEmailSettings() {
  const key = process.env.RESEND_API_KEY
  const from = process.env.ASSIGNMENT_EMAIL_FROM
  if (process.env.ASSIGNMENT_EMAIL_ENABLED !== 'true' || !key || !from) return null
  return { key, from, onlyEmail: process.env.ASSIGNMENT_EMAIL_TEST_TO?.trim().toLowerCase() || null }
}

export async function sendExchangeEmail(settings: { key: string; from: string }, message: {
  email: string
  subject: string
  text: string
  html?: string
  idempotencyKey: string
}): Promise<{ state: DeliveryState; id: string | null }> {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${settings.key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': message.idempotencyKey,
      },
      body: JSON.stringify({
        from: settings.from,
        to: [message.email],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(4000),
    })
    if (response.status === 429) return { state: 'queued', id: null }
    if (!response.ok) {
      const rejected = response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status)
      return { state: rejected ? 'failed' : 'unknown', id: null }
    }
    const { id } = await response.json()
    return typeof id === 'string' && id ? { state: 'accepted', id } : { state: 'unknown', id: null }
  } catch {
    return { state: 'unknown', id: null }
  }
}

export async function dispatchAssignments(exchange: string | null, budgetMs = 45_000) {
  const settings = exchangeEmailSettings()
  if (!settings) return
  const db = database()
  if (!db) throw new Error('Assignment email storage is not configured')

  const deadline = Date.now() + budgetMs
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc('santa_claim_assignment_email', { exchange, only_email: settings.onlyEmail }).maybeSingle()
    if (error) throw new Error('Could not claim an assignment email')
    if (!data) return

    const link = new URL(`/wishlist/${data.private_token}`, appUrl()).href
    const intro = 'Names have been drawn. Open your private assignment link to see who you drew and view their current wishlist.'
    const { state, id } = await sendExchangeEmail(settings, {
      email: data.email,
      subject: `Your Secret Santa assignment for ${data.exchange_name}`,
      text: `${intro}\n\n${link}${exchangeDetailsText(data.details)}`,
      html: exchangeEmailContent({ name: data.exchange_name, paragraphs: [intro], details: data.details,
        cta: 'View my assignment', url: link }),
      idempotencyKey: `santa-box-assignment/${data.giver_id}${data.send_version ? `/${data.send_version}` : ''}`,
    })
    const { error: finishError } = await db.rpc('santa_finish_assignment_email', {
      giver: data.giver_id, version: data.send_version, result: state, message_id: id,
    })
    if (finishError) throw new Error('Could not record assignment email status')
    if (state === 'queued') return
    await setTimeout(650)
  }
}
