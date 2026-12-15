'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import type { FormEvent } from 'react'
import { editWishlist } from '@/app/actions'
import { serializeWishlist, wishlistDraftItems } from '@/lib/wishlist-draft'
import { maxWishlistPreviews, productPageUrl, wishlistLimit, wishlistLinkTitle, type ProductPreview } from '@/lib/wishlist-links'
import { WishlistLink, WishlistText } from '../wishlist-row'

const limitMessage = 'Use up to 2,000 characters for the whole wishlist.'

export function WishlistEditor({ token, wishlist }: { token: string; wishlist: string }) {
  const [items, setItems] = useState(() => wishlistDraftItems(wishlist))
  const nextId = useRef(items.length)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()
  const [previews, setPreviews] = useState<Record<string, ProductPreview | null>>({})
  const previewUrls = JSON.stringify([...new Set(items.flatMap(({ row }) => {
    const url = row.kind === 'link' ? productPageUrl(row.href) : null
    return url ? [url.href] : []
  }))].slice(0, maxWishlistPreviews))

  useEffect(() => {
    const urls: string[] = JSON.parse(previewUrls)
    if (!urls.length) return
    const controller = new AbortController()
    fetch(`/wishlist/${token}/edit/previews`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: previewUrls, signal: controller.signal,
    })
      .then(async (response) => {
        if (response.ok && !controller.signal.aborted) {
          const result = await response.json() as Record<string, ProductPreview | null>
          if (!controller.signal.aborted) setPreviews(result)
        }
      })
      .catch(() => { /* Link rows already have a usable fallback. */ })
    return () => controller.abort()
  }, [previewUrls, token])

  function addItems() {
    const added = wishlistDraftItems(input, nextId.current)
    if (!added.length) {
      setError('Enter at least one gift idea or link.')
      return
    }
    const updated = [...items, ...added]
    if (serializeWishlist(updated).length > wishlistLimit) {
      setError(limitMessage)
      return
    }
    nextId.current += added.length
    setItems(updated)
    setInput('')
    setError('')
    setSaved(false)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const added = wishlistDraftItems(input, nextId.current)
    const updated = [...items, ...added]
    const value = serializeWishlist(updated)
    if (value.length > wishlistLimit) {
      setError(limitMessage)
      return
    }
    setError('')
    setSaved(false)
    startTransition(async () => {
      try {
        const result = await editWishlist(token, value)
        if (result.error) {
          setError(result.error)
          return
        }
        nextId.current += added.length
        setItems(updated)
        setInput('')
        setSaved(true)
      } catch {
        setError('Your wishlist couldn’t be saved. Please try again.')
      }
    })
  }

  function removeItem(id: number) {
    setItems(items.filter((item) => item.id !== id))
    setError('')
    setSaved(false)
  }

  return (
    <form onSubmit={save} className="wishlist-editor">
      <div className="field-group">
        <label htmlFor="gift-ideas">Add gift ideas</label>
        <textarea id="gift-ideas" rows={3} value={input} disabled={pending}
          aria-describedby="wishlist-limit"
          onChange={(event) => { setInput(event.target.value); setError(''); setSaved(false) }} />
        <small id="wishlist-limit">Add one gift idea or product link per line. Up to 2,000 characters total.</small>
      </div>
      <button className="secondary" type="button" disabled={pending} onClick={addItems}>Add items</button>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <section aria-labelledby="wishlist-items-heading">
        <h2 id="wishlist-items-heading">Your wishlist items</h2>
        {items.length ? <ul className="wishlist-items">
          {items.map(({ id, row }) => {
            const url = row.kind === 'link' ? productPageUrl(row.href) : null
            const preview = url ? previews[url.href] : null
            const name = row.kind === 'text' ? row.text : preview?.title || wishlistLinkTitle(row.href)
            return (
              <li className="item-row wishlist-edit-row" key={id}>
                {row.kind === 'text'
                  ? <span className="wishlist-edit-text"><WishlistText text={row.text} /></span>
                  : <WishlistLink {...row} preview={preview} />}
                <button type="button" className="wishlist-remove" aria-label={`Remove ${name}`}
                  disabled={pending} onClick={() => removeItem(id)}>
                  <img src="/brand/delete-exchange.svg" width={16} height={16} alt="" />
                </button>
              </li>
            )
          })}
        </ul> : <p className="panel empty-wishlist">Your wishlist is empty.</p>}
      </section>
      {saved && <p className="notice notice-success" role="status">
        <img src="/brand/success.svg" width={16} height={16} alt="" /> Wishlist saved.
      </p>}
      <div className="wishlist-edit-actions">
        <Link className="button-link secondary" href={`/wishlist/${token}`}>Cancel</Link>
        <button disabled={pending}>{pending ? 'Saving wishlist…' : 'Save wishlist'}</button>
      </div>
    </form>
  )
}
