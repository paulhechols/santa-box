import Link from 'next/link'
import { requestPasswordReset } from '../actions'
import { AuthPanel, authNotice, EmailField, BackToSignIn } from '../auth-panel'

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const checked = (await searchParams).notice === 'check-email'
  const message = await authNotice(searchParams, {
    details: 'Enter a valid email address.',
    expired: 'Request a fresh password reset link to continue.',
    error: 'We couldn’t request a password reset right now. Try again later.',
  })
  if (checked) {
    return (
      <AuthPanel title="Check your email" icon="/brand/account-email.svg" description="If there’s a Santa Box account for that address, you’ll receive a password reset link.">
        <Link className="button-link secondary" href="/auth/sign-in">Back to sign-in</Link>
      </AuthPanel>
    )
  }
  return (
    <AuthPanel title="Reset your password" description="Enter the email address you use for Santa Box." message={message}>
      <form action={requestPasswordReset}>
        <EmailField />
        <button>Send reset link</button>
      </form>
      <BackToSignIn />
    </AuthPanel>
  )
}
