import 'server-only'

import { setTimeout } from 'node:timers/promises'
import { exchangeEmailSettings, sendExchangeEmail } from './email'
import { exchangeEmailContent } from './exchange-email-content'
import { appUrl, database } from './supabase'

export async function dispatchWishlistUpdates() {
  const settings = exchangeEmailSettings()
  if (!settings) return
  const db = database()
  if (!db) throw new Error('Wishlist email storage is not configured')

  const deadline = Date.now() + 45_000
  const intro = 'Your recipient updated their wishlist. Use your private link to see their latest gift ideas.'
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc('santa_claim_wishlist_email', { only_email: settings.onlyEmail }).maybeSingle()
    if (error) throw new Error('Could not claim a wishlist email')
    if (!data) return

    const url = new URL(`/wishlist/${data.private_token}`, appUrl()).href
    const eligible = await db.rpc('santa_recheck_wishlist_email', { job: data.id })
    if (eligible.error) throw new Error('Could not recheck a wishlist email')
    const state = eligible.data ? (await sendExchangeEmail(settings, {
      email: data.email,
      subject: 'Your Santa Box recipient updated their wishlist',
      text: `${intro}\n\n${url}`,
      html: exchangeEmailContent({ name: 'Wishlist updated', paragraphs: [intro], details: {}, cta: 'View updated wishlist', url }),
      idempotencyKey: `santa-box-wishlist-update/${data.id}`,
    })).state : 'cancelled'
    const finished = await db.rpc('santa_finish_wishlist_email', { job: data.id, result: state })
    if (finished.error) throw new Error('Could not record wishlist email status')
    if (state === 'queued') return
    if (state !== 'cancelled') await setTimeout(650)
  }
}
