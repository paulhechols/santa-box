import assert from 'node:assert/strict'
import test from 'node:test'
import { parseProductPreview, productPageUrl, wishlistLinks, wishlistLinkTitle, wishlistRows } from '../lib/wishlist-links.ts'

test('linkifies wishlist URLs without consuming notes and punctuation', () => {
  const wishlist = 'Gloves (https://www.target.com/p/gloves), or see example.com/gifts. Contact me@example.com.'
  const links = wishlistLinks(wishlist)
  assert.deepEqual(links.map(({ href }) => href), ['https://www.target.com/p/gloves', 'https://example.com/gifts'])
  assert.equal(wishlist.slice(links[0].end, links[1].start), '), or see ')
  assert.equal(wishlist.slice(links[1].end), '. Contact me@example.com.')
})

test('previews only supported product pages and uses public product metadata', () => {
  assert.equal(productPageUrl('https://example.com/p/gloves'), null)
  assert.equal(productPageUrl('https://www.target.com/account'), null)
  assert.equal(productPageUrl('https://www.target.com/p/gloves?tracking=123#top').href, 'https://www.target.com/p/gloves')
  assert.equal(productPageUrl('https://truebrvnd.com/products/upside-down-dallas-navy-white').hostname, 'truebrvnd.com')
  assert.equal(productPageUrl('https://www.sonos.com/en-us/shop/roam-2-white?utm_source=test').search, '')
  assert.equal(productPageUrl('https://blackstoneproducts.com/products/adventure-ready-5pc-tool-kit').hostname, 'blackstoneproducts.com')
  assert.equal(productPageUrl('https://truebrvnd.com.evil.test/products/hat'), null)
  const target = new URL('https://www.target.com/p/gloves')
  assert.deepEqual(parseProductPreview(`
    <title>Store</title>
    <meta content="Wool &amp; Leather Gloves" property="og:title">
    <meta property="og:image" content="https://target.scene7.com/gloves.jpg">
  `, target), { title: 'Wool & Leather Gloves', image: 'https://target.scene7.com/gloves.jpg', favicon: null })
  assert.deepEqual(parseProductPreview(`
    <title>Wool Gloves</title>
    <meta property="og:image" content="https://example.com/gloves.jpg">
  `, target), { title: 'Wool Gloves', image: null, favicon: null })
  assert.equal(parseProductPreview('<html></html>', target), null)
})

test('uses product schema, social metadata and approved favicons', () => {
  const page = new URL('https://truebrvnd.com/products/hat')
  assert.deepEqual(parseProductPreview(`
    <title>Store</title>
    <meta property="og:image" content="https://untrusted.test/image.jpg">
    <link rel="shortcut icon" href="/cdn/shop/favicon.png">
    <script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Dallas Hat","image":[{"contentUrl":"//cdn.shopify.com/hat.jpg"}]}]}</script>
  `, page), { title: 'Dallas Hat', image: 'https://cdn.shopify.com/hat.jpg', favicon: 'https://truebrvnd.com/cdn/shop/favicon.png' })
  assert.deepEqual(parseProductPreview(`
    <meta name="twitter:title" content="Blue hat">
    <meta name="twitter:image" content="/cdn/shop/hat.jpg">
    <link rel="apple-touch-icon" href="https://untrusted.test/icon.png">
  `, page), { title: 'Blue hat', image: 'https://truebrvnd.com/cdn/shop/hat.jpg', favicon: null })
})

test('uses readable labels without exposing URL query strings or fragments', () => {
  const href = 'https://www.sonos.com/en-us/shop/roam-2-white?utm_source=google#color'
  assert.equal(wishlistLinkTitle(href), 'Roam 2 White')
  assert.equal(wishlistRows(href)[0].href, href)
  assert.equal(wishlistLinkTitle('https://example.com/gifts/wool%20socks.html?query=yes'), 'Wool Socks')
  assert.equal(wishlistLinkTitle('https://example.com/'), 'example.com')
  assert.equal(wishlistLinkTitle('https://example.com/p/9934421'), 'example.com')
})

test('groups each idea and each product link into a separate row, including older mixed entries', () => {
  assert.deepEqual(wishlistRows('https://example.com/gloves\r\nGift card\r\n\r\nIn blue: https://example.com/hat'), [
    { kind: 'link', href: 'https://example.com/gloves', label: 'https://example.com/gloves', note: '' },
    { kind: 'text', text: 'Gift card' },
    { kind: 'link', href: 'https://example.com/hat', label: 'https://example.com/hat', note: 'In blue:' },
  ])
  const older = wishlistRows('Try https://example.com/one or https://example.com/two, in medium.')
  assert.deepEqual(older.map(({ note }) => note), ['Try', 'or , in medium.'])
})
