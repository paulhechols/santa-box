import { signIn } from './actions'

const notices: Record<string, string> = {
  setup: 'Organizer sign-in will be available once Supabase and Google are configured.',
  signin: 'Sign in with Google to open the organizer dashboard.',
  auth: 'Google sign-in could not be completed. Please try again.',
}

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : null
  return (
    <section className="panel hero">
      <h1>Secret Santa, kept secret.</h1>
      <p>Start an exchange, share one invitation, and let Santa Box draw the names.</p>
      <form action={signIn}><button>Continue with Google</button></form>
      {message && <p className="notice" role="status">{message}</p>}
      <p>Joining an exchange? Open your organizer’s invitation link. Gift Givers can join without an account.</p>
    </section>
  )
}
