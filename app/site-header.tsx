import Link from 'next/link'
import { organizerDisplayName } from '@/lib/invitation-content'
import { currentOrganizerAccount } from '@/lib/supabase'
import { OrganizerAccountMenu } from './organizer-account-menu'

type GiftExchangeNav = {
  token?: string
  drawn: boolean
  current?: 'own' | 'recipient'
}

export async function SiteHeader({ showSignIn = false, organizer, giftExchange }: {
  showSignIn?: boolean
  organizer?: Record<string, unknown>
  giftExchange?: GiftExchangeNav
}) {
  const profile = organizer ?? (showSignIn ? (await currentOrganizerAccount())?.user_metadata : undefined)
  const name = profile && organizerDisplayName(profile)

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="wordmark"><img src="/brand/logo-cream.svg" width={143} height={31.2} alt="Santa Box" /></Link>
        <div className="site-header-actions">
          {giftExchange && (
            <details className="header-account gift-exchange-menu">
              <summary className="header-account-trigger">
                My gift exchange
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <nav className="header-account-options" aria-label="My gift exchange">
                <a href={giftExchange.token ? `/wishlist/${giftExchange.token}/edit` : '/my-exchange?view=wishlist'}
                  aria-current={giftExchange.current === 'own' ? 'page' : undefined}>My wishlist</a>
                {giftExchange.drawn
                  ? <a href={giftExchange.token ? `/wishlist/${giftExchange.token}` : '/my-exchange'}
                      aria-current={giftExchange.current === 'recipient' ? 'page' : undefined}>My recipient’s wishlist</a>
                  : <p className="header-account-name">Waiting for the draw</p>}
                <a href="/find-exchange">Find another exchange</a>
              </nav>
            </details>
          )}
          {showSignIn && !giftExchange && <a href="/find-exchange" className="header-sign-in">My gift exchange</a>}
          {profile ? <OrganizerAccountMenu name={name} />
            : showSignIn && <a href="/auth/sign-in" className="header-sign-in">Organizer sign-in</a>}
        </div>
      </div>
    </header>
  )
}
