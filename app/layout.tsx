import type { Metadata } from 'next'
import '@fontsource-variable/instrument-sans'
import './style.css'
import { SiteFooter } from './site-footer'

export const metadata: Metadata = { title: 'Santa Box', description: 'A private Secret Santa exchange.' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<SiteFooter /></body></html>
}
