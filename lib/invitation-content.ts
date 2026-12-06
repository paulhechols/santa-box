const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => entities[char])
}

export function invitationContent(link: string, profile: Record<string, unknown>) {
  const organizerName = [profile.full_name, profile.name, profile.display_name]
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.replace(/\s+/g, ' ').trim())
    .find(Boolean)
  const intro = 'You’ve been invited to join a Secret Santa exchange on Santa Box. Open this link to join and add your wishlist.'
  const sender = 'Santa Box sent this invitation on behalf of your gift exchange organizer'
  const footer = organizerName ? `${sender}, ${organizerName}.` : `${sender}.`
  return {
    text: `${intro}\n\n${link}\n\n${footer}`,
    html: `<p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(link)}">Join the exchange</a></p><p>${escapeHtml(footer)}</p>`,
  }
}
