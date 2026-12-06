'use client'

import { useState } from 'react'

export function ProductThumbnail({ image }: { image: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={failed ? 'item-icon item-link-icon' : 'item-icon item-photo'}>
      {failed
        ? <img src="/brand/link.svg" width={16} height={16} alt="" />
        : <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
    </span>
  )
}
