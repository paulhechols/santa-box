import Link from 'next/link'
import { signIn } from './actions'
import { SiteHeader } from './site-header'

const notices: Record<string, string> = {
  setup: 'Organizer sign-in will be available once Supabase and Google are configured.',
  signin: 'Sign in with Google to open the organizer dashboard.',
  auth: 'Google sign-in could not be completed. Please try again.',
}
const steps = [
  ['Set up your exchange', 'Sign in with Google and give your exchange a name.'],
  ['Share the invite', 'Send one link. Gift Givers can join and add a wishlist without an account.'],
  ['Draw names', 'Each Gift Giver gets a private wishlist link by email.'],
]

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : null
  return (
    <>
      <SiteHeader showSignIn />
      <main className="home-page">
        <section className="home-hero">
          <div className="home-intro">
            <h1>Secret Santa,<br />wrapped up.</h1>
            <p>Start an exchange, share one invite link, and let Santa Box draw the names.</p>
            <div className="home-sign-in"><form action={signIn}><button>Continue with Google</button></form><Link href="/auth/sign-up">Sign up with email</Link></div>
          </div>
          <div className="hero-preview" aria-hidden="true">
            <img className="hero-parcel" src="/brand/parcel.svg" width={219} height={196} alt="" />
            <img className="hero-sparkle" src="/brand/sparkle.svg" width={48} height={49} alt="" />
            <img className="hero-sparkle-small" src="/brand/sparkle-small.svg" width={18} height={19} alt="" />
            <div className="assignment-sample">
              <img src="/brand/logo-color.svg" width={108} height={23.56} alt="" />
              <strong>You drew Sam!</strong>
              <span>Winter Family Exchange</span>
              <span>View Sam’s wishlist →</span>
            </div>
          </div>
        </section>
        {message && <p className="notice" role="status">{message}</p>}
        <section className="home-steps" aria-label="How it works">
          {steps.map(([title, description]) => (
            <div key={title}><h2>{title}</h2><p>{description}</p></div>
          ))}
        </section>
        <p className="home-guest panel"><strong>Joining an exchange?</strong> Open the invitation link your organizer shared.</p>
      </main>
    </>
  )
}
