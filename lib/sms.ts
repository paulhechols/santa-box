import 'server-only'

import { isPhone } from './phone'
import { appUrl, database } from './supabase'

type SendResult = { state: 'accepted' | 'test'; id?: string }
type SmsProvider = {
  name: 'test' | 'dialpad' | 'telnyx'
  send(to: string, text: string): Promise<SendResult>
}

class RejectedMessage extends Error {}

// Dialpad message IDs are int64. Preserve their original digits from JSON.
export function parseDialpad(body: string) {
  return JSON.parse(body, (key, value, context?: { source: string }) =>
    key === 'id' && typeof value === 'number' ? context?.source : value,
  )
}

async function send(url: string, apiKey: string, body: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  })
  if (response.status >= 400 && response.status < 500 && ![408, 409, 429].includes(response.status)) {
    throw new RejectedMessage()
  }
  if (!response.ok) throw new Error('SMS outcome unknown')
  return response
}

function accepted(id: unknown): SendResult {
  if (typeof id !== 'string' || !id) throw new Error('SMS provider did not return a message ID')
  return { state: 'accepted', id }
}

function smsProvider(): { provider: SmsProvider; onlyPhone: string | null } | null {
  const selected = process.env.SMS_PROVIDER ?? 'test'
  if (selected === 'test') {
    return { provider: { name: 'test', async send() { return { state: 'test' } } }, onlyPhone: null }
  }

  if (process.env.SMS_SENDER_APPROVED !== 'true' || appUrl().protocol !== 'https:') return null
  const smokeNumber = process.env.SMS_SMOKE_TEST_TO
  const onlyPhone = smokeNumber && isPhone(smokeNumber) ? smokeNumber : null
  if (smokeNumber && !onlyPhone) return null
  if (!onlyPhone && (process.env.SMS_DELIVERY_VERIFIED !== 'true' || process.env.VERCEL_ENV === 'preview')) return null

  if (selected === 'dialpad') {
    const key = process.env.DIALPAD_API_KEY
    const from = process.env.DIALPAD_FROM_NUMBER
    if (!key || !from || !isPhone(from) || !process.env.DIALPAD_WEBHOOK_SECRET) return null
    return { onlyPhone, provider: {
      name: 'dialpad',
      async send(to, text) {
        const response = await send('https://dialpad.com/api/v2/sms', key, { from_number: from, to_numbers: [to], text })
        return accepted(parseDialpad(await response.text()).id)
      },
    } }
  }

  if (selected === 'telnyx') {
    const key = process.env.TELNYX_API_KEY
    const from = process.env.TELNYX_FROM_NUMBER
    if (!key || !from || !isPhone(from)) return null
    return { onlyPhone, provider: {
      name: 'telnyx',
      async send(to, text) {
        const response = await send('https://api.telnyx.com/v2/messages', key, { from, to, text })
        return accepted((await response.json()).data?.id)
      },
    } }
  }

  return null
}

export async function dispatchAssignments(exchange: string | null) {
  const db = database()
  const configuration = smsProvider()
  if (!db || !configuration) return
  const { provider, onlyPhone } = configuration

  async function processBatch() {
    if (!db) return
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, error } = await db.rpc('santa_claim', {
        sender: provider.name, exchange, only_phone: onlyPhone, test_only: provider.name === 'test',
      }).maybeSingle()
      if (error) throw new Error('Could not claim assignment delivery')
      if (!data) return

      let state: SendResult['state'] | 'failed' | 'unknown'
      let id: string | null = null
      try {
        const link = new URL(`/wishlist/${data.private_token}`, appUrl())
        const result = await provider.send(data.phone, `Santa Box: Your Secret Santa assignment is ready. Open your recipient’s wishlist: ${link} Reply STOP to opt out.`)
        state = result.state
        id = result.id ?? null
      } catch (error) {
        state = error instanceof RejectedMessage ? 'failed' : 'unknown'
      }

      const { error: finishError } = await db.rpc('santa_finish', {
        giver: data.giver_id, result: state, message_id: id,
      })
      if (finishError) throw new Error('Could not record assignment delivery')
    }
  }

  const results = await Promise.allSettled([processBatch(), processBatch(), processBatch()])
  if (results.some(({ status }) => status === 'rejected')) throw new Error('Assignment delivery processing failed')
}

export async function refreshTelnyxStatuses() {
  const db = database()
  const key = process.env.TELNYX_API_KEY
  if (!db || !key) return
  const { data, error } = await db.rpc('santa_poll_telnyx')
  if (error) throw new Error('Could not poll delivery status')

  const results = await Promise.allSettled((data ?? []).map(async ({ provider_id }) => {
    const response = await fetch(`https://api.telnyx.com/v2/messages/${encodeURIComponent(provider_id)}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) return
    const status = (await response.json()).data?.to?.[0]?.status
    const finalStatuses = {
      delivered: 'delivered', sending_failed: 'failed', delivery_failed: 'failed', delivery_unconfirmed: 'unknown',
    } as const
    if (!Object.hasOwn(finalStatuses, String(status))) return
    const result = finalStatuses[status as keyof typeof finalStatuses]
    const { error: updateError } = await db.rpc('santa_telnyx_status', { message_id: provider_id, result })
    if (updateError) throw new Error('Could not update delivery status')
  }))
  if (results.some(({ status }) => status === 'rejected')) throw new Error('Delivery status processing failed')
}
