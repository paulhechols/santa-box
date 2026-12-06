import Link from 'next/link'
import { confirmAuthEmail } from '../actions'
import { AuthPanel } from '../auth-panel'

export default async function ConfirmPage({ searchParams }: {
  searchParams: Promise<{ token_hash?: string; type?: string }>
}) {
  const { token_hash, type } = await searchParams
  const recovery = type === 'recovery'
  const usable = typeof token_hash === 'string' && /^[a-z\d_-]{16,256}$/i.test(token_hash) &&
    (type === 'email' || recovery)

  return (
    <AuthPanel title={recovery ? 'Reset your password' : 'Confirm your email'}
      message={usable ? undefined : 'This link is invalid or has expired.'}>
      {usable ? <form action={confirmAuthEmail}>
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={type} />
        <button>{recovery ? 'Continue to password reset' : 'Confirm email'}</button>
      </form> : <div className="account-recovery-links"><Link className="account-link" href="/auth/verify-email">Request a new verification email</Link><Link className="account-link" href="/auth/forgot-password">Request a reset link</Link></div>}
    </AuthPanel>
  )
}
