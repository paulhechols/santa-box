'use server'

import { headers } from 'next/headers'
import { readFeedback, sendFeedbackEmail } from '@/lib/feedback'

type FeedbackResult = { status: 'idle' | 'success' | 'error'; message?: string }

export async function submitFeedback(_: FeedbackResult, form: FormData): Promise<FeedbackResult> {
  const submission = readFeedback(form)
  if ('error' in submission) return { status: 'error', message: submission.error }

  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.ASSIGNMENT_EMAIL_FROM
  const to = process.env.FEEDBACK_TO_EMAIL
  if (apiKey && from && to) {
    try {
      const userAgent = (await headers()).get('user-agent') ?? ''
      if (await sendFeedbackEmail(submission.feedback, { apiKey, from, to }, userAgent)) {
        return { status: 'success' }
      }
    } catch {
      // Keep the submitted feedback and email addresses out of application logs.
    }
  }
  return { status: 'error', message: 'We could not send your feedback right now. Please try again.' }
}
