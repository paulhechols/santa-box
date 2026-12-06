import assert from 'node:assert/strict'
import test from 'node:test'
import { parseProductPreview, productPageUrl, wishlistLinks, wishlistRows } from '../lib/wishlist-links.ts'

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
  assert.deepEqual(parseProductPreview(`
    <title>Store</title>
    <meta content="Wool &amp; Leather Gloves" property="og:title">
    <meta property="og:image" content="https://target.scene7.com/gloves.jpg">
  `), { title: 'Wool & Leather Gloves', image: 'https://target.scene7.com/gloves.jpg' })
  assert.deepEqual(parseProductPreview(`
    <title>Wool Gloves</title>
    <meta property="og:image" content="https://example.com/gloves.jpg">
  `), { title: 'Wool Gloves', image: null })
  assert.equal(parseProductPreview('<html></html>'), null)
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
