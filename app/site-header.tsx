import Link from 'next/link'

export function SiteHeader({ showSignIn = false }: { showSignIn?: boolean }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="wordmark"><img src="/brand/logo-cream.svg" width={143} height={31.2} alt="Santa Box" /></Link>
        {showSignIn && <Link href="/auth/sign-in" className="header-sign-in">Organizer sign-in</Link>}
      </div>
    </header>
  )
}
