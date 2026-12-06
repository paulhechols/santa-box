import Link from 'next/link'
import { signIn } from '@/app/actions'
import { signInWithEmail } from '../actions'
import { AuthPanel, authNotice } from '../auth-panel'

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const message = await authNotice(searchParams, {
    credentials: 'Check your email and password and try again.',
    unconfirmed: 'Confirm your email using the link we sent before signing in.',
  })
  return (
    <AuthPanel title="Organizer sign in" message={message}>
      <form action={signInWithEmail}>
        <label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
        <button>Sign in</button>
      </form>
      <form action={signIn}><button className="secondary">Continue with Google</button></form>
      <p><Link href="/auth/forgot-password">Forgot password?</Link> · <Link href="/auth/sign-up">Create an account</Link></p>
    </AuthPanel>
  )
}
