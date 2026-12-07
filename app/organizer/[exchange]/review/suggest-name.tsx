'use client'

import { useActionState } from 'react'
import { suggestDrawExclusion } from '@/app/actions'

export function SuggestName({ exchange, request }: { exchange: string; request: string }) {
  const [result, action, pending] = useActionState(async () => suggestDrawExclusion(exchange, request), null)
  return (
    <form action={action}>
      <button className="secondary" disabled={pending}>{pending ? 'Finding a suggestion…' : 'Suggest a match'}</button>
      {result && <small role="status">{result.name
        ? `Suggested match: ${result.name}. Select that Gift Giver and confirm if it’s correct.`
        : result.message}</small>}
    </form>
  )
}
