export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email) ? email : null
}

export const maxInvitationRecipients = 20
export const maxInvitationInput = 6000

export function parseInvitationRecipients(input: string): { recipients: string[] } | { error: string } {
  if (input.length > maxInvitationInput) return { error: 'Enter up to 20 email addresses, one per line.' }
  const lines = input.split(/\r\n|\n|\r/).map((line) => line.trim()).filter(Boolean)
  if (!lines.length) return { error: 'Enter at least one email address.' }

  const recipients = new Set<string>()
  for (const line of lines) {
    const email = normalizeEmail(line)
    if (!email) return { error: `Check ${line.slice(0, 80)} and enter a valid email address.` }
    recipients.add(email)
    if (recipients.size > maxInvitationRecipients) return { error: 'Enter up to 20 email addresses, one per line.' }
  }
  return { recipients: [...recipients] }
}
