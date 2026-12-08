import { wishlistLinks, wishlistRows, type WishlistRow } from './wishlist-links'

type DraftItem = { id: number; lineId: number; original: string; row: WishlistRow }

export function wishlistDraftItems(value: string, firstId = 0): DraftItem[] {
  const items: DraftItem[] = []
  for (const line of value.split(/\r?\n/)) {
    if (!line.trim()) continue
    const lineId = firstId + items.length
    const links = wishlistLinks(line)
    wishlistRows(line).forEach((row, index, rows) => {
      // Keep the original pieces of legacy lines that render as multiple rows.
      const start = index ? links[index - 1].end : 0
      const end = index === rows.length - 1 ? line.length : links[index].end
      items.push({ id: firstId + items.length, lineId, original: line.slice(start, end), row })
    })
  }
  return items
}

export function serializeWishlist(items: DraftItem[]) {
  return items.map((item, index) =>
    (index && items[index - 1].lineId !== item.lineId ? '\n' : '') + item.original,
  ).join('')
}
