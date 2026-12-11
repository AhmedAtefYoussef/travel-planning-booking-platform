import type { MailMessage, Mailer } from '../../src/common/contracts';

/**
 * GEN-01-B test double for MAILER: records every email instead of sending it, and can be told to fail
 * the next sends. Use as `{ provide: MAILER, useValue: new FakeMailer() }` in createTestApp.
 */
export class FakeMailer implements Mailer {
  enabled = true;
  readonly sent: MailMessage[] = [];
  private failures = 0;

  appUrl(path: string): string {
    return `http://app.test${path}`;
  }

  /** The next `count` sends reject like an SMTP server that is down. */
  failNext(count: number): void {
    this.failures = count;
  }

  to(email: string): MailMessage[] {
    return this.sent.filter((m) => m.to === email);
  }

  send(message: MailMessage): Promise<void> {
    if (this.failures > 0) {
      this.failures--;
      return Promise.reject(new Error('Connection timeout'));
    }
    this.sent.push(message);
    return Promise.resolve();
  }
}
