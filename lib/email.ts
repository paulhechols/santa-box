import 'server-only'

import { setTimeout } from 'node:timers/promises'
import type { DeliveryState } from './database.types'
import { appUrl, database } from './supabase'

async function sendAssignment(key: string, from: string, assignment: {
  giver_id: string
  email: string
  private_token: string
}): Promise<{ state: DeliveryState; id: string | null }> {
  const link = new URL(`/wishlist/${assignment.private_token}`, appUrl()).href
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `santa-box-assignment/${assignment.giver_id}`,
      },
      body: JSON.stringify({
        from,
        to: [assignment.email],
        subject: 'Your Santa Box assignment is ready',
        text: `Names have been drawn! Open your private link to see who you’re shopping for and their wishlist.\n\n${link}`,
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

export async function dispatchAssignments(exchange: string | null) {
  const key = process.env.RESEND_API_KEY
  const from = process.env.ASSIGNMENT_EMAIL_FROM
  if (process.env.ASSIGNMENT_EMAIL_ENABLED !== 'true' || !key || !from) return
  const db = database()
  if (!db) throw new Error('Assignment email storage is not configured')
  const onlyEmail = process.env.ASSIGNMENT_EMAIL_TEST_TO?.trim().toLowerCase() || null

  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc('santa_claim_email', { exchange, only_email: onlyEmail }).maybeSingle()
    if (error) throw new Error('Could not claim an assignment email')
    if (!data) return

    const { state, id } = await sendAssignment(key, from, data)
    const { error: finishError } = await db.rpc('santa_finish_email', {
      giver: data.giver_id, result: state, message_id: id,
    })
    if (finishError) throw new Error('Could not record assignment email status')
    if (state === 'queued') return
    await setTimeout(650)
  }
}
