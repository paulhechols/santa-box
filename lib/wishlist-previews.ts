import 'server-only'

import { parseProductPreview } from './wishlist-links'

const MAX_METADATA_BYTES = 256 * 1024
const PRODUCT_PREVIEW_TIMEOUT_MS = 6500

export async function readProductPreview(url: URL) {
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(PRODUCT_PREVIEW_TIMEOUT_MS),
      cache: 'no-store',
      headers: { Accept: 'text/html' },
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || !response.body) {
      await response.body?.cancel()
      return null
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let bytes = 0
    let html = ''
    try {
      while (bytes < MAX_METADATA_BYTES) {
        const { done, value } = await reader.read()
        if (done) break
        html += decoder.decode(value.subarray(0, MAX_METADATA_BYTES - bytes), { stream: true })
        bytes += value.byteLength
        const headEnd = html.toLowerCase().indexOf('</head>')
        if (headEnd >= 0) return parseProductPreview(html.slice(0, headEnd + 7))
      }
      return parseProductPreview(html + decoder.decode())
    } finally {
      await reader.cancel().catch(() => {})
    }
  } catch {
    return null
  }
}
