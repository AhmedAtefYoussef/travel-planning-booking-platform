/**
 * Mailer contract (GEN-01-B): email via SMTP. Types only. Register under MAILER.
 */

/* ----------------------------------------------------------------------------------------------
 * Email via SMTP (GEN-01-B, mail -> notifications, users). The mail module provides it under MAILER.
 * Without SMTP settings `enabled` is false and `send` only logs, so development and tests need no inbox.
 * -------------------------------------------------------------------------------------------- */

export interface MailMessage {
  to: string;
  subject: string;
  /** Plain text body; every message is readable without HTML. */
  text: string;
}

export interface Mailer {
  /** True when SMTP is configured; callers may skip queueing emails otherwise. */
  readonly enabled: boolean;
  /** Absolute frontend URL of a route such as /bookings/flights/<id>. */
  appUrl(path: string): string;
  /** Sends one email; rejects when the SMTP server refuses it. */
  send(message: MailMessage): Promise<void>;
}
