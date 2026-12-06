export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email) ? email : null
}
