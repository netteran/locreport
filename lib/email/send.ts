import { Resend } from 'resend'

export const SITE_URL = 'https://locreport.com'

export const DIGEST_FROM_NAME = 'LocReport Weekly'

// Falls back to Resend's shared onboarding sender until the locreport.com
// domain is verified in Resend — set DIGEST_FROM_EMAIL once it is. A bare
// address (weekly@locreport.com) gets the display name, so inboxes show
// "LocReport Weekly" rather than the address; a value that already carries a
// name ("Name <addr>") is used as it is.
export function digestFrom(): string {
  const configured = process.env.DIGEST_FROM_EMAIL?.trim()
  if (!configured) return `${DIGEST_FROM_NAME} <onboarding@resend.dev>`
  return configured.includes('<') ? configured : `${DIGEST_FROM_NAME} <${configured}>`
}

// Reuse the verified digest sender for other transactional mail (e.g. the
// contact form), swapping only the display name.
export function fromWithName(displayName: string): string {
  const source = digestFrom()
  const email = source.match(/<([^>]+)>/)?.[1] ?? source
  return `${displayName} <${email}>`
}

export function getResend(): Resend {
  return new Resend(process.env.RESEND_API_KEY)
}
