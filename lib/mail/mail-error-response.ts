import { NextResponse } from 'next/server'
import { MAIL_DELIVERY_ERROR_MESSAGE, MailDeliveryError } from './mailer'

/** Answers 503 when an email could not be sent; rethrows anything else. */
export function mailErrorResponse(err: unknown): NextResponse {
  if (!(err instanceof MailDeliveryError)) throw err
  console.error(err.message)
  return NextResponse.json({ error: MAIL_DELIVERY_ERROR_MESSAGE }, { status: 503 })
}
