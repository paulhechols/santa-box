import { NextResponse } from 'next/server'
import { appUrl, authClient } from '@/lib/supabase'

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code')
  const auth = await authClient()
  let destination = auth ? '/auth/sign-in?notice=auth' : '/auth/sign-in?notice=setup'
  if (code && auth) {
    const { error } = await auth.auth.exchangeCodeForSession(code)
    if (!error) destination = '/organizer'
  }
  return NextResponse.redirect(new URL(destination, appUrl()), { headers: { 'Cache-Control': 'private, no-store' } })
}
