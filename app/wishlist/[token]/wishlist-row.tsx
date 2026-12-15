import { productPageUrl, wishlistLinkTitle, type ProductPreview } from '@/lib/wishlist-links'
import { ProductThumbnail } from './product-thumbnail'

type LinkDetails = { href: string; note: string }

export function WishlistLink({ href, note, preview }: LinkDetails & { preview?: ProductPreview | null }) {
  const domain = new URL(href).hostname.replace(/^www\./, '')
  const product = productPageUrl(href)
  const favicon = preview?.favicon ?? (product ? new URL('/favicon.ico', product).href : null)
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="item-row item-link">
      <ProductThumbnail key={JSON.stringify([preview?.image, favicon])} image={preview?.image} favicon={favicon} />
      <span className="item-details">
        <strong>{preview?.title || wishlistLinkTitle(href)}<span className="visually-hidden"> (opens in a new tab)</span></strong>
        <small>{domain}</small>
        {note && <small>{note}</small>}
      </span>
      <img className="item-external" src="/brand/external-link.svg" width={16} height={16} alt="" />
    </a>
  )
}

export function WishlistText({ text }: { text: string }) {
  return <>
    <span className="item-icon item-text-icon"><img src="/brand/text-idea.svg" width={16} height={16} alt="" /></span>
    <strong>{text}</strong>
  </>
}
