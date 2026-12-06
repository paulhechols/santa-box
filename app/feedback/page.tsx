import { SiteHeader } from '@/app/site-header'
import { feedbackSource } from '@/lib/feedback'
import { FeedbackForm } from './feedback-form'

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams
  const source = feedbackSource(typeof from === 'string' ? from : '/feedback')
  return (
    <>
      <SiteHeader />
      <main className="wishlist-page feedback-page">
        <h1>Send feedback</h1>
        <p>Tell us what happened or what could make Santa Box better.</p>
        <FeedbackForm source={source} />
      </main>
    </>
  )
}
