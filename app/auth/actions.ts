'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { normalizeEmail } from '@/lib/email-address'
import { appUrl, authClient } from '@/lib/supabase'

function field(form: FormData, name: string) {
  const value = form.get(name)
  return typeof value === 'string' ? value : ''
}

function validPassword(password: string) {
  return password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72
}

export async function signUpWithEmail(form: FormData) {
  const email = normalizeEmail(field(form, 'email'))
  const password = field(form, 'password')
  if (!email || !validPassword(password)) redirect('/auth/sign-up?notice=details')
  const auth = await authClient()
  if (!auth) redirect('/auth/sign-up?notice=setup')
  const { data, error } = await auth.auth.signUp({ email, password })
  if (error && error.code !== 'user_already_exists') redirect('/auth/sign-up?notice=error')
  // An immediate signup session indicates Confirm email is disabled in Supabase.
  if (data.session) {
    await auth.auth.signOut({ scope: 'local' })
    redirect('/auth/sign-up?notice=setup')
  }
  const store = await cookies()
  store.set('santa-verify-email', email, {
    httpOnly: true, secure: appUrl().protocol === 'https:', sameSite: 'lax', maxAge: 900, path: '/auth',
  })
  redirect('/auth/verify-email')
}

export async function resendVerification(form: FormData) {
  const store = await cookies()
  const email = normalizeEmail(store.get('santa-verify-email')?.value ?? field(form, 'email'))
  if (!email) redirect('/auth/verify-email?notice=details')
  const auth = await authClient()
  if (!auth) redirect('/auth/verify-email?notice=setup')
  const { error } = await auth.auth.resend({ type: 'signup', email })
  if (error?.status === 429) redirect('/auth/verify-email?notice=limited')
  if (error && !['user_not_found', 'email_already_confirmed'].includes(error.code ?? '')) {
    redirect('/auth/verify-email?notice=error')
  }
  redirect('/auth/verify-email?notice=sent')
}

export async function signInWithEmail(form: FormData) {
  const email = normalizeEmail(field(form, 'email'))
  const password = field(form, 'password')
  if (!email || !password) redirect('/auth/sign-in?notice=credentials')
  const auth = await authClient()
  if (!auth) redirect('/auth/sign-in?notice=setup')
  const { error } = await auth.auth.signInWithPassword({ email, password })
  if (error?.code === 'email_not_confirmed') redirect('/auth/sign-in?notice=unconfirmed')
  if (error) redirect('/auth/sign-in?notice=credentials')
  redirect('/organizer')
}

export async function requestPasswordReset(form: FormData) {
  const email = normalizeEmail(field(form, 'email'))
  if (!email) redirect('/auth/forgot-password?notice=details')
  const auth = await authClient()
  if (!auth) redirect('/auth/forgot-password?notice=setup')
  const { error } = await auth.auth.resetPasswordForEmail(email, {
    redirectTo: new URL('/auth/confirm', appUrl()).href,
  })
  if (error && error.code !== 'user_not_found') redirect('/auth/forgot-password?notice=error')
  redirect('/auth/forgot-password?notice=check-email')
}

export async function confirmAuthEmail(form: FormData) {
  const token_hash = field(form, 'token_hash')
  const type = field(form, 'type')
  if (!/^[a-z\d_-]{16,256}$/i.test(token_hash) || (type !== 'email' && type !== 'recovery')) {
    redirect('/auth/confirm?notice=invalid')
  }
  const auth = await authClient()
  if (!auth) redirect('/auth/confirm?notice=setup')
  const { error } = await auth.auth.verifyOtp({ token_hash, type })
  if (error) redirect('/auth/confirm?notice=invalid')
  if (type === 'recovery') redirect('/auth/reset-password')
  const store = await cookies()
  store.set('santa-verify-email', '', { path: '/auth', maxAge: 0 })
  await auth.auth.signOut({ scope: 'local' })
  redirect('/auth/sign-in?notice=verified')
}

export async function resetPassword(form: FormData) {
  const password = field(form, 'password')
  if (!validPassword(password)) {
    redirect('/auth/reset-password?notice=details')
  }
  const auth = await authClient()
  if (!auth) redirect('/auth/reset-password?notice=setup')
  const { data: { user } } = await auth.auth.getUser()
  if (!user?.email_confirmed_at || user.is_anonymous) redirect('/auth/forgot-password?notice=expired')
  const { error } = await auth.auth.updateUser({ password })
  if (error) redirect('/auth/reset-password?notice=error')
  await auth.auth.signOut({ scope: 'local' })
  redirect('/auth/reset-password?notice=updated')
}
