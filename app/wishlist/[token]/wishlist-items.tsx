import { Suspense } from 'react'
import { maxWishlistPreviews, productPageUrl, wishlistRows, type WishlistRow } from '@/lib/wishlist-links'
import { readProductPreview } from '@/lib/wishlist-previews'
import { WishlistLink, WishlistText } from './wishlist-row'

async function ProductLink({ url, ...link }: Extract<WishlistRow, { kind: 'link' }> & { url: URL }) {
  return <WishlistLink {...link} preview={await readProductPreview(url)} />
}

export function WishlistItems({ wishlist }: { wishlist: string }) {
  let previews = 0
  return (
    <ul className="wishlist-items">
      {wishlistRows(wishlist).map((row, index) => {
        if (row.kind === 'text') return (
          <li className="item-row" key={index}>
            <WishlistText text={row.text} />
          </li>
        )
        const productUrl = previews < maxWishlistPreviews ? productPageUrl(row.href) : null
        if (productUrl) previews++
        const { href, label, note } = row
        const fallback = <WishlistLink href={href} label={label} note={note} />
        return (
          <li key={index}>
            {productUrl ? <Suspense fallback={fallback}><ProductLink {...row} url={productUrl} /></Suspense>
              : fallback}
          </li>
        )
      })}
    </ul>
  )
}
