import type { Metadata } from 'next'
import Script from 'next/script'
import { SiteHeader } from './site-header'

const productionUrl = 'https://santabox.io'
const shareImage = {
  url: '/santa-box-social-share-centered.png',
  width: 1200,
  height: 630,
  alt: 'Santa Box — Secret Santa, wrapped up.',
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : productionUrl),
  openGraph: {
    type: 'website',
    title: 'Santa Box',
    description: 'A private Secret Santa exchange.',
    url: productionUrl,
    images: [shareImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Santa Box',
    description: 'A private Secret Santa exchange.',
    images: [{ url: shareImage.url, alt: shareImage.alt }],
  },
}

const notices: Record<string, string> = {
  setup: 'Organizer sign-in will be available once Supabase and Google are configured.',
  signin: 'Sign in with Google to open the organizer dashboard.',
  auth: 'Google sign-in could not be completed. Please try again.',
}
const steps = [
  ['Set up your exchange', 'Sign in or create an organizer account, then give your exchange a name.'],
  ['Share the invite', 'Send one link. Gift Givers can join and add a wishlist without an account.'],
  ['Draw names', 'Each Gift Giver gets a private wishlist link by email.'],
]

export default async function Home({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : null
  return (
    <>
      {process.env.VERCEL_ENV === 'production' && (
        <Script id="santa-box-tag-manager" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
var script = document.createElement('script');
script.async = true;
script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-T6R28652';
document.head.appendChild(script);`}
        </Script>
      )}
      <SiteHeader showSignIn />
      <main className="home-page">
        <section className="home-hero">
          <div className="home-hero-sparkles" aria-hidden="true">
            <img src="/brand/sparkle.svg" width={48} height={49} alt="" />
            <img src="/brand/sparkle.svg" width={48} height={49} alt="" />
            <img src="/brand/sparkle-small.svg" width={18} height={19} alt="" />
          </div>
          <div className="home-intro">
            <h1>Secret Santa,<br />wrapped up.</h1>
            <p>Start an exchange, share one invite link, and let Santa Box draw the names.</p>
            <a className="button-link" href="/auth/sign-in">Start a gift exchange</a>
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
