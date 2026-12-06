import { Suspense } from 'react'
import { parseProductPreview, productPageUrl, wishlistLinks } from '@/lib/wishlist-links'

const MAX_METADATA_BYTES = 256 * 1024

async function readProductPreview(url: URL) {
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(1800),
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

function WishlistLink({ href, label }: { href: string; label: string }) {
  return <a href={href} rel="noreferrer">{label}</a>
}

async function ProductLink({ href, label, url }: { href: string; label: string; url: URL }) {
  const preview = await readProductPreview(url)
  if (!preview) return <WishlistLink href={href} label={label} />
  return (
    <a href={href} rel="noreferrer" className={preview.image ? 'wishlist-product' : undefined}>
      {preview.image && <img src={preview.image} alt="" width={56} height={56} loading="lazy" referrerPolicy="no-referrer" />}
      <span>{preview.title}</span>
    </a>
  )
}

export function WishlistItems({ wishlist }: { wishlist: string }) {
  let start = 0
  let previews = 0
  const parts = wishlistLinks(wishlist).map((link) => {
    const text = wishlist.slice(start, link.start)
    start = link.end
    const productUrl = previews < 4 ? productPageUrl(link.href) : null
    if (productUrl) previews++
    const fallback = <WishlistLink href={link.href} label={link.label} />
    return (
      <span key={link.start}>
        {text}
        {productUrl
          ? <Suspense fallback={fallback}><ProductLink href={link.href} label={link.label} url={productUrl} /></Suspense>
          : fallback}
      </span>
    )
  })
  return <p className="wishlist">{parts}{wishlist.slice(start)}</p>
}
