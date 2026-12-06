import Link from 'next/link'
import { redirect } from 'next/navigation'
import { currentOrganizer } from '@/lib/supabase'
import { signInWithEmail } from '../actions'
import { PasswordField } from '../account-fields'
import { AccountGuestNote, AuthPanel, authNotice, EmailField, GoogleSignIn } from '../auth-panel'

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (await currentOrganizer()) redirect('/organizer')
  const { notice } = await searchParams
  const message = await authNotice(searchParams, {
    credentials: 'Check your email and password and try again.',
    auth: 'Google sign-in could not be completed. Please try again.',
    unconfirmed: 'Verify your email address before signing in.',
    verified: 'Your email is verified. Sign in to start your exchange.',
  })
  return (
    <AuthPanel title="Organizer sign-in" description="Sign in to create or manage your gift exchanges."
      message={message} success={notice === 'verified'}>
      {notice === 'unconfirmed' && <Link className="account-link" href="/auth/verify-email">Resend verification email</Link>}
      <form action={signInWithEmail}>
        <EmailField />
        <PasswordField placeholder="Enter your password" />
        <Link className="account-link" href="/auth/forgot-password">Forgot password?</Link>
        <button>Sign in</button>
      </form>
      <GoogleSignIn />
      <p>New to Santa Box? <Link className="account-link" href="/auth/sign-up">Create an account</Link></p>
      <AccountGuestNote />
    </AuthPanel>
  )
}
