import { exchangeEmailSettings } from '@/lib/email'
import { database } from '@/lib/supabase'

export async function organizerCards(owner: string, exchange?: string) {
  const db = database()
  const email = exchangeEmailSettings()
  const result = await db?.rpc('santa_organizer_cards', {
    owner, only_email: email?.onlyEmail ?? null,
    ...(exchange ? { selected_exchange: exchange } : {}),
  })
  if (db && result?.error?.code === 'PGRST202' && !exchange) {
    return { ...await db.rpc('santa_dashboard', { owner }), emailEnabled: Boolean(email), configured: true }
  }
  return { data: result?.data, error: result?.error, emailEnabled: Boolean(email), configured: Boolean(db) }
}
