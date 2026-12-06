import { cookies } from 'next/headers'
import { resendVerification } from '../actions'
import { AuthPanel, authNotice, EmailField, BackToSignIn } from '../auth-panel'

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const email = (await cookies()).get('santa-verify-email')?.value
  const { notice } = await searchParams
  const message = await authNotice(searchParams, {
    sent: 'If your account still needs verification, a new link is on its way.',
    details: 'Enter a valid email address.',
    limited: 'Wait a minute before requesting another verification email.',
    error: 'We couldn’t resend your verification email. Try again in a moment.',
  })
  return (
    <AuthPanel title={email ? "Check your email" : "Verify your email"} icon="/brand/account-email.svg" description={email
      ? 'Open the link we sent to verify your email address. Then sign in to start your exchange.'
      : 'Enter your email address to request a new verification link.'}
      message={message} success={notice === 'sent'}>
      {email && <p className="account-verify-hint">Didn’t get the email? Check your spam folder or request a new link.</p>}
      <form action={resendVerification}>
        {!email && <EmailField />}
        <button className="secondary">Resend verification email</button>
      </form>
      <BackToSignIn />
    </AuthPanel>
  )
}
