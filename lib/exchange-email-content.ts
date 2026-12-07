import type { ExchangeDetails } from './exchange-details'
import { exchangeDetailLines } from './exchange-details'

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeEmailHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => entities[char])
}

export function exchangeEmailContent({ name, paragraphs, details, cta, url, footer }: {
  name: string
  paragraphs: string[]
  details?: ExchangeDetails | null
  cta: string
  url: string
  footer?: string
}) {
  const escape = escapeEmailHtml
  const lines = exchangeDetailLines(details)
  const detailsHtml = lines.length ? `<div style="background:#d3f2e5;border-radius:8px;padding:16px;margin:16px 0">
  <h2 style="color:#00584e;font-size:17px;margin:0 0 8px">Gift Exchange details</h2>
  ${lines.map(({label,value,url}) => `<p style="margin:0 0 8px"><strong>${escape(label)}</strong><br>${url
    ? `<a href="${escape(url)}" style="color:#00584e">${escape(value)}</a>` : escape(value).replace(/\n/g, '<br>')}</p>`).join('')}
  </div>` : ''
  return `<div style="background:#faf9f5;padding:20px;font:15px/1.5 Arial,sans-serif;color:#22181a">
  <div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e7dcd4;border-radius:12px;padding:20px">
    <p style="margin:0 0 12px;padding-bottom:10px;border-bottom:1px solid #e7dcd4;color:#00584e"><strong>Santa Box</strong></p>
    <h1 style="font-size:24px;line-height:1.2;margin:0 0 12px">${escape(name)}</h1>
    ${paragraphs.map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('')}
    ${detailsHtml}
    <p><a href="${escape(url)}" style="display:inline-block;background:#d91c38;color:#fff;border-radius:8px;padding:10px 15px;text-decoration:none;font-weight:bold">${escape(cta)}</a></p>
    ${footer ? `<p style="color:#6c5558;font-size:13px">${escape(footer)}</p>` : ''}
  </div>
</div>`
}
