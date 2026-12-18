import nodemailer from 'nodemailer'

export type MailMessage = {
  to: string
  subject: string
  text: string
  html: string
}

export type MailSender = (message: MailMessage) => Promise<void>

/** An email could not be sent; routes answer 503 with MAIL_DELIVERY_ERROR_MESSAGE. */
export class MailDeliveryError extends Error {
  constructor(cause: unknown) {
    super(`Email delivery failed: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'MailDeliveryError'
  }
}

export const MAIL_DELIVERY_ERROR_MESSAGE =
  'No pudimos enviar el correo en este momento. Inténtalo de nuevo en unos minutos.'

let senderOverride: MailSender | null = null

/** Replaces the SMTP sender (tests capture messages; null restores SMTP). */
export function setMailSenderForTests(sender: MailSender | null): void {
  senderOverride = sender
}

/**
 * Sends through the SMTP relay in SMTP_HOST. The production relay (Google Workspace
 * smtp-relay) authorises the VPS IP, so there is no login: it needs STARTTLS on 587 and
 * an EHLO name from the domain (SMTP_EHLO_NAME), like the server's msmtp.
 */
export async function sendMail(message: MailMessage): Promise<void> {
  try {
    await deliver(message)
  } catch (err) {
    throw new MailDeliveryError(err)
  }
}

async function deliver(message: MailMessage): Promise<void> {
  if (senderOverride) return senderOverride(message)

  const host = process.env.SMTP_HOST?.trim()
  const from = process.env.MAIL_FROM?.trim()
  if (!host || !from) {
    throw new Error('Email is not configured: set SMTP_HOST and MAIL_FROM.')
  }
  const transport = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: false,
    requireTLS: true,
    name: process.env.SMTP_EHLO_NAME?.trim() || undefined,
  })
  await transport.sendMail({ from, ...message })
}
