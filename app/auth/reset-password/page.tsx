import { redirect } from 'next/navigation'
import { authClient } from '@/lib/supabase'
import { resetPassword } from '../actions'
import { AuthPanel, authNotice } from '../auth-panel'

export const dynamic = 'force-dynamic'

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const auth = await authClient()
  const { data } = await auth?.auth.getUser() ?? {}
  if (!data?.user?.email_confirmed_at || data.user.is_anonymous) redirect('/auth/forgot-password?notice=expired')
  const message = await authNotice(searchParams, {
    details: 'Use a password of at least eight characters and make sure both entries match.',
    error: 'We couldn’t save that password. Try a different password or request a new reset link.',
  })
  return (
    <AuthPanel title="Choose a new password" message={message}>
      <form action={resetPassword}>
        <label>New password<input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
        <label>Confirm new password<input type="password" name="confirmation" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
        <button>Save password</button>
      </form>
    </AuthPanel>
  )
}
