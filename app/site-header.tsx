import Link from 'next/link'
import { organizerDisplayName } from '@/lib/invitation-content'
import { currentOrganizerAccount } from '@/lib/supabase'
import { OrganizerAccountMenu } from './organizer-account-menu'

export async function SiteHeader({ showSignIn = false, organizer }: {
  showSignIn?: boolean
  organizer?: Record<string, unknown>
}) {
  const profile = organizer ?? (showSignIn ? (await currentOrganizerAccount())?.user_metadata : undefined)
  const name = profile && organizerDisplayName(profile)

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="wordmark"><img src="/brand/logo-cream.svg" width={143} height={31.2} alt="Santa Box" /></Link>
        {profile ? <OrganizerAccountMenu name={name} />
          : showSignIn && <a href="/auth/sign-in" className="header-sign-in">Organizer sign-in</a>}
      </div>
    </header>
  )
}
