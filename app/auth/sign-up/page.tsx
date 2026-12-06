import Link from 'next/link'
import { redirect } from 'next/navigation'
import { currentOrganizer } from '@/lib/supabase'
import { signUpWithEmail } from '../actions'
import { PasswordField } from '../account-fields'
import { AccountGuestNote, AuthPanel, authNotice, EmailField, GoogleSignIn } from '../auth-panel'

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (await currentOrganizer()) redirect('/organizer')
  const message = await authNotice(searchParams, {
    details: 'Enter a valid email address and a password of at least eight characters.',
    error: 'We couldn’t create your account right now. Check your details and try again later.',
  })
  return (
    <AuthPanel title="Create an organizer account" description="Set up your account to start a gift exchange." message={message}>
      <form action={signUpWithEmail}>
        <EmailField />
        <PasswordField placeholder="Create a password" isNew />
        <small>Use at least eight characters.</small>
        <button>Create account</button>
      </form>
      <GoogleSignIn />
      <p>Already have an account? <Link className="account-link" href="/auth/sign-in">Sign in</Link></p>
      <AccountGuestNote />
    </AuthPanel>
  )
}
