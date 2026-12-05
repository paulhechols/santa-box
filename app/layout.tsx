import type { Metadata } from 'next'
import Link from 'next/link'
import './style.css'

export const metadata: Metadata = { title: 'Santa Box', description: 'A private Secret Santa exchange.' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="site-header"><Link href="/" className="wordmark">Santa Box</Link></header>
        <main>{children}</main>
      </body>
    </html>
  )
}
