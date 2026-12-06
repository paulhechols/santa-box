import Link from 'next/link'
import { redirect } from 'next/navigation'
import { authClient } from '@/lib/supabase'
import { resetPassword } from '../actions'
import { PasswordField } from '../account-fields'
import { AuthPanel, authNotice } from '../auth-panel'

export const dynamic = 'force-dynamic'

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if ((await searchParams).notice === 'updated') {
    return (
      <AuthPanel title="Password updated" icon="/brand/success.svg" description="You can now sign in with your new password.">
        <Link className="button-link" href="/auth/sign-in">Back to sign-in</Link>
      </AuthPanel>
    )
  }
  const auth = await authClient()
  const { data } = await auth?.auth.getUser() ?? {}
  if (!data?.user?.email_confirmed_at || data.user.is_anonymous) redirect('/auth/forgot-password?notice=expired')
  const message = await authNotice(searchParams, {
    details: 'Use a password of at least eight characters.',
    error: 'We couldn’t save that password. Try a different password or request a new reset link.',
  })
  return (
    <AuthPanel title="Choose a new password" description="Use your new password the next time you sign in." message={message}>
      <form action={resetPassword}>
        <PasswordField label="New password" placeholder="Enter a new password" isNew />
        <button>Save new password</button>
      </form>
    </AuthPanel>
  )
}
