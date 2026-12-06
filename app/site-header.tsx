import Link from 'next/link'
import { signIn } from './actions'

export function SiteHeader({ showSignIn = false }: { showSignIn?: boolean }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="wordmark"><img src="/brand/logo-cream.svg" width={143} height={31.2} alt="Santa Box" /></Link>
        {showSignIn && <form action={signIn}><button className="header-sign-in">Organizer sign in</button></form>}
      </div>
    </header>
  )
}
