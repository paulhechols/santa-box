import Link from 'next/link'
import { signUpWithEmail } from '../actions'
import { AuthPanel, authNotice } from '../auth-panel'

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const checked = (await searchParams).notice === 'check-email'
  const message = await authNotice(searchParams, {
    'check-email': 'Check your inbox for a confirmation link. If you already have an account, you can sign in or reset your password.',
    details: 'Enter a valid email address and a password of at least eight characters.',
    error: 'We couldn’t create your account right now. Check your details and try again later.',
  })
  return (
    <AuthPanel title="Create an organizer account" message={message} success={checked}>
      {!checked && <form action={signUpWithEmail}>
        <label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
        <label>Password<input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={72} aria-describedby="password-hint" required /></label>
        <small id="password-hint">Use at least eight characters.</small>
        <button>Create account</button>
      </form>}
      <p><Link href="/auth/sign-in">Back to sign in</Link></p>
    </AuthPanel>
  )
}
