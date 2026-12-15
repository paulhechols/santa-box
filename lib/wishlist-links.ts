import { linkifyit } from 'linkify-it'
import { DomUtils, parseDocument } from 'htmlparser2'

export const wishlistLimit = 2000
export const maxWishlistPreviews = 4

const linkify = linkifyit({ fuzzyLink: true, fuzzyEmail: false, fuzzyIP: false })

export function wishlistLinks(text: string) {
  return (linkify.match(text) ?? []).flatMap((match) => {
    const href = match.schema === '' ? `https://${match.raw}` : match.url
    try {
      const url = new URL(href)
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return []
      return [{ start: match.index, end: match.lastIndex, label: match.raw, href: url.href }]
    } catch {
      return []
    }
  })
}

const productPaths = new Map<string, RegExp>([
  ['www.amazon.com', /\/(?:dp|gp\/product)\/[a-z0-9]{10}(?:\/|$)/i],
  ['www.target.com', /^\/p\//],
  ['www.walmart.com', /^\/ip\//],
  ['www.etsy.com', /^\/listing\/\d+/],
  ['www.bestbuy.com', /^\/site\//],
  ['truebrvnd.com', /^\/products\/[^/]+\/?$/],
  ['blackstoneproducts.com', /^\/products\/[^/]+\/?$/],
  ['www.sonos.com', /^\/[a-z]{2}-[a-z]{2}\/shop\/[^/]+\/?$/i],
])
const imageHosts = new Set([
  'm.media-amazon.com',
  'target.scene7.com',
  'i5.walmartimages.com',
  'i.etsystatic.com',
  'pisces.bbystatic.com',
  'cdn.shopify.com',
  'media.sonos.com',
])

export function productPageUrl(href: string) {
  const url = URL.parse(href)
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password ||
      !productPaths.get(url.hostname)?.test(url.pathname)) return null

  // Product identifiers for these page patterns live in the path.
  url.search = ''
  url.hash = ''
  return url
}

export function wishlistLinkTitle(href: string) {
  const url = new URL(href)
  const domain = url.hostname.replace(/^www\./, '')
  const segment = url.pathname.split('/').filter(Boolean).at(-1)
  if (!segment) return domain
  let decoded = segment
  try { decoded = decodeURIComponent(segment) } catch { /* An invalid escape is still safe to display. */ }
  const words = decoded.replace(/\.(?:html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim()
  if (!/\p{L}{2}/u.test(words) || /^[a-z0-9]{10,}$/i.test(words) && /\d/.test(words)) return domain
  return words.replace(/(^|\s)(\p{Ll})/gu, (_, space: string, letter: string) => space + letter.toUpperCase()).slice(0, 100)
}

export type ProductPreview = { title: string; image: string | null; favicon: string | null }

function schemaProduct(value: unknown, depth = 0): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || depth > 5) return
  if (Array.isArray(value)) {
    for (const item of value) {
      const product = schemaProduct(item, depth + 1)
      if (product) return product
    }
    return
  }
  const node = value as Record<string, unknown>
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']]
  return types.includes('Product') ? node : schemaProduct(node['@graph'], depth + 1)
}

function imageCandidates(value: unknown): unknown[] {
  return (Array.isArray(value) ? value : [value]).flatMap((image) => {
    if (!image || typeof image !== 'object') return [image]
    const entry = image as Record<string, unknown>
    return [entry.contentUrl, entry.url]
  })
}

export function parseProductPreview(html: string, page: URL): ProductPreview | null {
  const nodes = parseDocument(html).children
  const meta = new Map<string, string>()
  for (const node of DomUtils.findAll((tag) => tag.name === 'meta', nodes)) {
    const key = (node.attribs.property ?? node.attribs.name)?.toLowerCase()
    const content = node.attribs.content?.trim()
    if (key && content && !meta.has(key)) meta.set(key, content)
  }
  let product: Record<string, unknown> | undefined
  for (const script of DomUtils.findAll((tag) => tag.name === 'script' && tag.attribs.type === 'application/ld+json', nodes)) {
    try { product = schemaProduct(JSON.parse(DomUtils.textContent(script))) } catch { continue }
    if (product) break
  }
  const titleNode = DomUtils.findOne((node) => node.name === 'title', nodes)
  const title = [product?.name, meta.get('og:title'), meta.get('twitter:title'), titleNode && DomUtils.textContent(titleNode)]
    .find((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    ?.trim().replace(/\s+/g, ' ').slice(0, 180)
  function safeImage(source: unknown) {
    const url = typeof source === 'string' && source.trim() ? URL.parse(source, page) : null
    return url && url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      (url.origin === page.origin || imageHosts.has(url.hostname)) ? url.href : null
  }
  const image = [meta.get('og:image:secure_url'), meta.get('og:image'), ...imageCandidates(product?.image),
    meta.get('twitter:image'), meta.get('twitter:image:src')].map(safeImage).find(Boolean) ?? null
  const icons = DomUtils.findAll((tag) => tag.name === 'link' &&
    /(?:^|\s)(?:icon|apple-touch-icon)(?:\s|$)/i.test(tag.attribs.rel ?? ''), nodes)
  const favicon = icons.map((icon) => safeImage(icon.attribs.href)).find(Boolean) ?? null
  return title || image || favicon ? { title: title ?? wishlistLinkTitle(page.href), image, favicon } : null
}

export type WishlistRow =
  | { kind: 'text'; text: string }
  | { kind: 'link'; href: string; label: string; note: string }

export function wishlistRows(wishlist: string): WishlistRow[] {
  return wishlist.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).flatMap((line): WishlistRow[] => {
    const links = wishlistLinks(line)
    if (!links.length) return [{ kind: 'text', text: line }]
    return links.map((link, index) => {
      const preceding = line.slice(links[index - 1]?.end ?? 0, link.start).trim()
      const trailing = index === links.length - 1 ? line.slice(link.end).trim() : ''
      const note = [preceding, trailing].filter((text) => /[\p{L}\p{N}]/u.test(text)).join(' ')
      return { kind: 'link', href: link.href, label: link.label, note }
    })
  })
}
