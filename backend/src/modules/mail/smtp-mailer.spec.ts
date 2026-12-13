import type { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { SmtpMailer } from './smtp-mailer';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const sendMail = jest.fn();
const createTransportMock = createTransport as unknown as jest.Mock;

function mailer(env: Record<string, unknown>): SmtpMailer {
  const config = { get: (key: string) => env[key] } as unknown as ConfigService<
    never,
    true
  >;
  return new SmtpMailer(config);
}

describe('SmtpMailer: GEN-01-B', () => {
  beforeEach(() => {
    sendMail.mockReset().mockResolvedValue({});
    createTransportMock.mockReset().mockReturnValue({ sendMail });
  });

  it('GEN-01-B is disabled without SMTP_HOST: send resolves and nothing is sent', async () => {
    const m = mailer({});
    expect(m.enabled).toBe(false);
    await expect(
      m.send({ to: 'a@example.com', subject: 'Hi', text: 'Body' }),
    ).resolves.toBeUndefined();
    expect(createTransportMock).not.toHaveBeenCalled();
  });

  it('GEN-01-B sends through the configured SMTP server from MAIL_FROM', async () => {
    const m = mailer({
      SMTP_HOST: 'smtp.ethereal.email',
      SMTP_PORT: 587,
      SMTP_USER: 'test-user',
      SMTP_PASS: 'test-pass',
      MAIL_FROM: 'Travel <no-reply@travel.example>',
    });
    expect(m.enabled).toBe(true);
    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: { user: 'test-user', pass: 'test-pass' },
      }),
    );
    await m.send({ to: 'a@example.com', subject: 'Hi', text: 'Body' });
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Travel <no-reply@travel.example>',
      to: 'a@example.com',
      subject: 'Hi',
      text: 'Body',
    });
  });

  it('GEN-01-B rejects when the SMTP server refuses, so the job can retry', async () => {
    sendMail.mockRejectedValue(new Error('Invalid login: 535'));
    const m = mailer({ SMTP_HOST: 'smtp.example.com' });
    await expect(
      m.send({ to: 'a@example.com', subject: 'Hi', text: 'Body' }),
    ).rejects.toThrow('Invalid login');
  });

  it('GEN-01-B builds app links from APP_URL, else the first CORS origin, else localhost', () => {
    expect(
      mailer({ APP_URL: 'https://travel.example/' }).appUrl('/notifications'),
    ).toBe('https://travel.example/notifications');
    expect(
      mailer({
        CORS_ORIGINS: 'http://localhost:3001, https://other.example',
      }).appUrl('/login'),
    ).toBe('http://localhost:3001/login');
    expect(mailer({}).appUrl('login')).toBe('http://localhost:3001/login');
  });
});
