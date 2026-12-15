'use client'

import { useEffect, useRef, useState } from 'react'

export function ProductThumbnail({ image, favicon }: { image?: string | null; favicon: string | null }) {
  const [failed, setFailed] = useState<string[]>([])
  const imageRef = useRef<HTMLImageElement>(null)
  const productImage = image && !failed.includes(image) ? image : null
  const source = productImage || (favicon && !failed.includes(favicon) ? favicon : null)

  useEffect(() => {
    const node = imageRef.current
    if (source && node?.complete && !node.naturalWidth) {
      setFailed((previous) => previous.includes(source) ? previous : [...previous, source])
    }
  }, [source])

  return (
    <span className={productImage ? 'item-icon item-photo' : 'item-icon item-link-icon'}>
      {source
        ? <img key={source} ref={imageRef} src={source} alt="" width={productImage ? undefined : 20} height={productImage ? undefined : 20}
            loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed((previous) => [...previous, source])} />
        : <img src="/brand/link.svg" width={16} height={16} alt="" />}
    </span>
  )
}
