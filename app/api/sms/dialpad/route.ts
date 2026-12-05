import { compactVerify } from 'jose'
import { database } from '@/lib/supabase'
import { parseDialpad } from '@/lib/sms'

export async function POST(request: Request) {
  const secret = process.env.DIALPAD_WEBHOOK_SECRET
  if (!secret) return new Response(null, { status: 404 })
  let body
  try {
    const { payload } = await compactVerify((await request.text()).trim(), new TextEncoder().encode(secret), { algorithms: ['HS256'] })
    body = parseDialpad(new TextDecoder().decode(payload))
  } catch {
    return new Response(null, { status: 401 })
  }
  const result = body?.message_status === 'delivered' ? 'delivered' : body?.message_status === 'undelivered' ? 'failed' : null
  if (!result || body.direction !== 'outbound' || body.is_internal === true || body.from_number !== process.env.DIALPAD_FROM_NUMBER
    || typeof body.id !== 'string' || !/^\d{1,19}$/.test(body.id) || !Number.isSafeInteger(body.event_timestamp)) {
    return new Response(null, { status: 204 })
  }
  const db = database()
  if (!db) return new Response(null, { status: 503 })
  const { error } = await db.rpc('santa_dialpad_receipt', { message_id: body.id, result, event_time: body.event_timestamp })
  return new Response(null, { status: error ? 503 : 204 })
}
