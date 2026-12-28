'use server'

import { after } from 'next/server'
import { randomUUID } from 'node:crypto'
import { redirect } from 'next/navigation'
import { normalizeEmail } from '@/lib/email-address'
import { exchangeEmailSettings, sendExchangeEmail } from '@/lib/email'
import { escapeEmailHtml } from '@/lib/exchange-email-content'
import { appUrl, database, isToken } from '@/lib/supabase'

export async function requestExchangeLink(form: FormData) {
  const value = form.get('email')
  const email = typeof value === 'string' ? normalizeEmail(value) : null
  if (!email) redirect('/find-exchange?status=invalid')

  after(async () => {
    const settings = exchangeEmailSettings()
    if (!settings || (settings.onlyEmail && settings.onlyEmail !== email)) return
    const result = await database()?.rpc('santa_request_guest_recovery', { email })
    if (result?.error) {
      console.error('Could not prepare gift exchange recovery links')
      return
    }
    if (!result?.data?.length) return

    const links = result.data.map(({ exchange_name: name, recovery_token: token }) => ({
      name, url: new URL('/find-exchange/' + token, appUrl()).href,
    }))
    const intro = 'Open your gift exchange below. Each link can be used once within 30 minutes.'
    const text = [intro, ...links.map(({ name, url }) => name + '\n' + url)].join('\n\n')
    const html = '<h1>Your Santa Box gift exchanges</h1><p>' + intro + '</p><ul>' +
      links.map(({ name, url }) => '<li><a href="' + escapeEmailHtml(url) + '">' +
        escapeEmailHtml(name) + '</a></li>').join('') + '</ul>'
    await sendExchangeEmail(settings, {
      email, subject: 'Find your Santa Box gift exchange', text, html,
      idempotencyKey: 'santa-box-recovery/' + randomUUID(),
    })
  })
  redirect('/find-exchange?status=sent')
}

export async function openRecoveredExchange(recovery: string) {
  const result = typeof recovery === 'string' && isToken(recovery)
    ? await database()?.rpc('santa_redeem_guest_recovery', { recovery_token: recovery })
    : null
  if (!result?.data || result.error) redirect('/find-exchange?status=expired')
  redirect('/wishlist/' + result.data)
}
