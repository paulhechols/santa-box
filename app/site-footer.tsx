'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { feedbackSource } from '@/lib/feedback'

export function SiteFooter() {
  const source = feedbackSource(usePathname() ?? '/feedback')
  return (
    <footer className="site-footer">
      <Link href={{ pathname: '/feedback', query: { from: source } }}>Feedback</Link>
    </footer>
  )
}
