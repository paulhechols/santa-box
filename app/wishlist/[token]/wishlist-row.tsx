import type { ProductPreview } from '@/lib/wishlist-links'
import { ProductThumbnail } from './product-thumbnail'

type LinkDetails = { href: string; label: string; note: string }

export function WishlistLink({ href, label, note, preview }: LinkDetails & { preview?: ProductPreview | null }) {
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

export function WishlistText({ text }: { text: string }) {
  return <>
    <span className="item-icon item-text-icon"><img src="/brand/text-idea.svg" width={16} height={16} alt="" /></span>
    <strong>{text}</strong>
  </>
}
