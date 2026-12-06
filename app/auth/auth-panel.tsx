import Link from 'next/link'
import { signIn } from '@/app/actions'
import { SiteHeader } from '@/app/site-header'

export function AuthPanel({ title, description, message, success, icon, children }: {
  title: string
  description?: string
  message?: string
  success?: boolean
  icon?: string
  children: React.ReactNode
}) {
  return (
    <>
      <SiteHeader />
      <main className="account-page">
        <section className="panel account-panel">
          {icon && <span className="account-state-icon"><img src={icon} width={18} height={18} alt="" /></span>}
          <div className="account-intro">
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {message && <p className={`notice ${success ? 'notice-success' : 'notice-error'}`} role="status">{message}</p>}
          {children}
        </section>
        <div className="account-art" aria-hidden="true">
          <img src="/brand/santa-offering-a-gift.svg" width={400} height={400} alt="" />
        </div>
      </main>
    </>
  )
}

export function GoogleSignIn() {
  return (
    <>
      <p className="account-divider">or</p>
      <form action={signIn}>
        <button className="account-google secondary">
          <img src="/brand/google-g.svg" width={16} height={16} alt="" />
          Continue with Google
        </button>
      </form>
    </>
  )
}

export function AccountGuestNote() {
  return <p className="account-guest-note">Joining an exchange? Open the invite link your organizer shared.</p>
}

export function BackToSignIn() {
  return <Link className="account-link" href="/auth/sign-in">Back to sign-in</Link>
}

export async function authNotice(
  searchParams: Promise<{ notice?: string }>, messages: Record<string, string>,
) {
  const { notice } = await searchParams
  if (notice === 'setup') return 'Organizer sign-in is unavailable right now. Please try again later.'
  return typeof notice === 'string' && Object.hasOwn(messages, notice) ? messages[notice] : undefined
}

export function EmailField() {
  return (
    <label>Email address
      <input type="email" name="email" autoComplete="email" placeholder="you@example.com"
        maxLength={254} required />
    </label>
  )
}
