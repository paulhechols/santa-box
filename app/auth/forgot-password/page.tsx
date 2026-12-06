import Link from 'next/link'
import { requestPasswordReset } from '../actions'
import { AuthPanel, authNotice } from '../auth-panel'

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const checked = (await searchParams).notice === 'check-email'
  const message = await authNotice(searchParams, {
    'check-email': 'If an account uses that email address, we’ll send a password reset link.',
    details: 'Enter a valid email address.',
    expired: 'Request a fresh password reset link to continue.',
    error: 'We couldn’t request a password reset right now. Try again later.',
  })
  return (
    <AuthPanel title="Forgot your password?" message={message} success={checked}>
      {!checked && <form action={requestPasswordReset}>
        <label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
        <button>Send reset link</button>
      </form>}
      <p><Link href="/auth/sign-in">Back to sign in</Link></p>
    </AuthPanel>
  )
}
