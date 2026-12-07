import { Suspense } from 'react'
import { parseProductPreview, productPageUrl, wishlistRows, type ProductPreview } from '@/lib/wishlist-links'
import { ProductThumbnail } from './product-thumbnail'

const MAX_METADATA_BYTES = 256 * 1024
const PRODUCT_PREVIEW_TIMEOUT_MS = 6500

async function readProductPreview(url: URL) {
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

type LinkDetails = { href: string; label: string; note: string }

function WishlistLink({ href, label, note, preview }: LinkDetails & { preview?: ProductPreview | null }) {
  const domain = new URL(href).hostname.replace(/^www\./, '')
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="item-row item-link">
      {preview?.image ? <ProductThumbnail image={preview.image} />
        : <span className="item-icon item-link-icon"><img src="/brand/link.svg" width={16} height={16} alt="" /></span>}
      <span className="item-details">
        <strong>{preview?.title || label}<span className="visually-hidden"> (opens in a new tab)</span></strong>
        <small>{domain}</small>
        {note && <small>{note}</small>}
      </span>
      <img className="item-external" src="/brand/external-link.svg" width={16} height={16} alt="" />
    </a>
  )
}

async function ProductLink({ url, ...link }: LinkDetails & { url: URL }) {
  return <WishlistLink {...link} preview={await readProductPreview(url)} />
}

export function WishlistItems({ wishlist }: { wishlist: string }) {
  let previews = 0
  return (
    <ul className="wishlist-items">
      {wishlistRows(wishlist).map((row, index) => {
        if (row.kind === 'text') return (
          <li className="item-row" key={index}>
            <span className="item-icon item-text-icon"><img src="/brand/text-idea.svg" width={16} height={16} alt="" /></span>
            <strong>{row.text}</strong>
          </li>
        )
        const productUrl = previews < 4 ? productPageUrl(row.href) : null
        if (productUrl) previews++
        const { href, label, note } = row
        const fallback = <WishlistLink href={href} label={label} note={note} />
        return (
          <li key={index}>
            {productUrl ? <Suspense fallback={fallback}><ProductLink href={href} label={label} note={note} url={productUrl} /></Suspense>
              : fallback}
          </li>
        )
      })}
    </ul>
  )
}
