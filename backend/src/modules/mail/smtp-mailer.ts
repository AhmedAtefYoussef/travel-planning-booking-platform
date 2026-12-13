import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { MailMessage, Mailer } from '../../common/contracts';
import type { EnvironmentVariables } from '../../config/env.validation';

const DEFAULT_FROM = 'Travel Platform <no-reply@travel.local>';
const DEFAULT_APP_URL = 'http://localhost:3001';
const SMTP_TIMEOUT_MS = 10_000;

/**
 * GEN-01-B: MAILER over SMTP (nodemailer). Configured by SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER,
 * SMTP_PASS and MAIL_FROM. Without SMTP_HOST it is disabled: `send` logs the recipient and subject only
 * (never the body, which may hold personal data) and resolves, so nothing depends on an inbox.
 */
@Injectable()
export class SmtpMailer implements Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private readonly transport: Transporter | null;
  private readonly from: string;
  private readonly baseUrl: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    const host = config.get('SMTP_HOST', { infer: true });
    const user = config.get('SMTP_USER', { infer: true });
    const pass = config.get('SMTP_PASS', { infer: true });
    this.from = config.get('MAIL_FROM', { infer: true }) ?? DEFAULT_FROM;
    const origin = (config.get('CORS_ORIGINS', { infer: true }) ?? '')
      .split(',')
      .map((o) => o.trim())
      .find(Boolean);
    this.baseUrl = (
      config.get('APP_URL', { infer: true }) ??
      origin ??
      DEFAULT_APP_URL
    ).replace(/\/+$/, '');
    this.transport = host
      ? createTransport({
          host,
          port: config.get('SMTP_PORT', { infer: true }) ?? 587,
          secure: config.get('SMTP_SECURE', { infer: true }) ?? false,
          auth: user ? { user, pass: pass ?? '' } : undefined,
          connectionTimeout: SMTP_TIMEOUT_MS,
          greetingTimeout: SMTP_TIMEOUT_MS,
          socketTimeout: SMTP_TIMEOUT_MS,
        })
      : null;
  }

  get enabled(): boolean {
    return this.transport !== null;
  }

  appUrl(path: string): string {
    return `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transport) {
      this.logger.log(
        `SMTP not configured; email not sent: "${message.subject}"`,
      );
      return;
    }
    await this.transport.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }
}
