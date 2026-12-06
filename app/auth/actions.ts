'use server'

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
  if (error) {
    if (error.code === 'user_already_exists') redirect('/auth/sign-up?notice=check-email')
    redirect('/auth/sign-up?notice=error')
  }
  // An immediate signup session indicates Confirm email is disabled in Supabase.
  if (data.session) {
    await auth.auth.signOut({ scope: 'local' })
    redirect('/auth/sign-up?notice=setup')
  }
  redirect('/auth/sign-up?notice=check-email')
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
  redirect(type === 'recovery' ? '/auth/reset-password' : '/organizer')
}

export async function resetPassword(form: FormData) {
  const password = field(form, 'password')
  if (!validPassword(password) || password !== field(form, 'confirmation')) {
    redirect('/auth/reset-password?notice=details')
  }
  const auth = await authClient()
  if (!auth) redirect('/auth/reset-password?notice=setup')
  const { data: { user } } = await auth.auth.getUser()
  if (!user?.email_confirmed_at || user.is_anonymous) redirect('/auth/forgot-password?notice=expired')
  const { error } = await auth.auth.updateUser({ password })
  if (error) redirect('/auth/reset-password?notice=error')
  redirect('/organizer?notice=password-updated')
}
