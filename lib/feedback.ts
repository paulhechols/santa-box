export const feedbackTypes = [
  'Gift exchange or wishlist',
  'Website bug',
  'Feature idea',
  'General feedback',
  'Other',
] as const

export function feedbackSource(path: string) {
  // Map tokenized URLs to route names before they reach the form or its email.
  const section = path.split(/[?#]/, 1)[0]?.split('/')[1]
  if (section === 'join' || section === 'wishlist' || section === 'organizer' || section === 'auth') {
    return `/${section}`
  }
  return path === '/' ? '/' : '/feedback'
}

function field(form: FormData, name: string, max: number) {
  const value = form.get(name)
  return typeof value === 'string'
    ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max + 1)
    : ''
}

type Feedback = {
  type: typeof feedbackTypes[number]
  name: string
  email: string
  message: string
  source: string
}

export function readFeedback(form: FormData): { feedback: Feedback } | { error: string } {
  if (field(form, 'company', 200)) return { error: 'Feedback submission was rejected.' }
  const requestedType = field(form, 'feedback_type', 80)
  const type = feedbackTypes.find((choice) => choice === requestedType)
  const name = field(form, 'name', 100)
  const email = field(form, 'email', 254)
  const message = field(form, 'message', 5000)
  if (!type) return { error: 'Choose a feedback type.' }
  if (message.length < 10) return { error: 'Message must be at least 10 characters.' }
  if (message.length > 5000) return { error: 'Message must be 5,000 characters or fewer.' }
  if (name.length > 100) return { error: 'Name must be 100 characters or fewer.' }
  if (email && (email.length > 254 || !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email))) {
    return { error: 'Enter a valid email address.' }
  }
  return { feedback: { type, name, email, message, source: feedbackSource(field(form, 'source', 500)) } }
}

export async function sendFeedbackEmail(
  feedback: Feedback, settings: { apiKey: string; from: string; to: string },
  userAgent: string, fetchImpl = fetch,
) {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: settings.from,
      to: [settings.to],
      reply_to: feedback.email || undefined,
      subject: `[Santa Box Feedback] ${feedback.type}`,
      text: [
        `Feedback type: ${feedback.type}`,
        feedback.name && `Name: ${feedback.name}`,
        feedback.email && `Email: ${feedback.email}`,
        `Submitted from: ${feedback.source}`,
        `Submitted at: ${new Date().toISOString()}`,
        userAgent && `User agent: ${userAgent.replace(/[\r\n]/g, '').slice(0, 300)}`,
      ].filter(Boolean).join('\n') + `\n\nMessage:\n${feedback.message}`,
    }),
    signal: AbortSignal.timeout(4000),
  })
  return response.ok
}
