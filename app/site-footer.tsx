'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { feedbackSource } from '@/lib/feedback'

export function SiteFooter() {
  const source = feedbackSource(usePathname() ?? '/feedback')
  return (
    <footer className="site-footer">
      {/* Leave the homepage's Tag Manager script behind when navigating to the feedback form. */}
      {source === '/' ? <a href="/feedback?from=%2F">Feedback</a>
        : <Link href={{ pathname: '/feedback', query: { from: source } }}>Feedback</Link>}
    </footer>
  )
}
