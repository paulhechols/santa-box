import { linkifyit } from 'linkify-it'
import { DomUtils, parseDocument } from 'htmlparser2'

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
])
const imageHosts = new Set([
  'm.media-amazon.com',
  'target.scene7.com',
  'i5.walmartimages.com',
  'i.etsystatic.com',
  'pisces.bbystatic.com',
])

export function productPageUrl(href: string) {
  const url = new URL(href)
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !productPaths.get(url.hostname)?.test(url.pathname)) return null

  // Product identifiers for these page patterns live in the path.
  url.search = ''
  url.hash = ''
  return url
}

export type ProductPreview = { title: string; image: string | null }

export function parseProductPreview(html: string): ProductPreview | null {
  const nodes = parseDocument(html).children
  const metadata = (property: string) => DomUtils.findOne(
    (node) => node.name === 'meta' && node.attribs.property?.toLowerCase() === property,
    nodes,
  )?.attribs.content
  const titleNode = DomUtils.findOne((node) => node.name === 'title', nodes)
  const title = (metadata('og:title') || (titleNode && DomUtils.textContent(titleNode)) || '')
    .trim().replace(/\s+/g, ' ').slice(0, 180)
  if (!title) return null

  let image: string | null = null
  const source = metadata('og:image:secure_url') || metadata('og:image')
  if (source) {
    try {
      const url = new URL(source)
      if (url.protocol === 'https:' && !url.port && !url.username && !url.password && imageHosts.has(url.hostname)) {
        image = url.href
      }
    } catch {
      // The link and title are still usable.
    }
  }
  return { title, image }
}
