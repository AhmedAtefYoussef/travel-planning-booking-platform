import { AppException } from '../../common/errors/app.exception';
import { assertEmailVerified } from '../../common/auth/email-verified';
import { Role } from '../../common/auth/auth.types';
import { EmailVerificationService } from './email-verification.service';

/** ACC-02: the link service with an in-memory fake of the one collection and the users service. */
function setup(mailerEnabled = true) {
  const rows = new Map<
    string,
    { userId: { toHexString(): string }; usedAt: Date | null; expiresAt: Date }
  >();
  const links = {
    updateOne: jest.fn(
      (
        filter: { userId: { toHexString(): string } },
        update: { $set: { tokenHash: string; expiresAt: Date; usedAt: null } },
      ) => {
        rows.set(update.$set.tokenHash, {
          userId: filter.userId,
          usedAt: null,
          expiresAt: update.$set.expiresAt,
        });
        return Promise.resolve();
      },
    ),
    findOneAndUpdate: jest.fn(
      (
        filter: { tokenHash: string; expiresAt: { $gt: Date } },
        update: { $set: { usedAt: Date } },
      ) => {
        const row = rows.get(filter.tokenHash);
        const ok =
          row && row.usedAt === null && row.expiresAt > filter.expiresAt.$gt;
        if (ok) row.usedAt = update.$set.usedAt;
        return {
          lean: () => ({ exec: () => Promise.resolve(ok ? row : null) }),
        };
      },
    ),
  };
  const users = {
    requireEmailVerification: jest.fn().mockResolvedValue(undefined),
    markEmailVerified: jest.fn().mockResolvedValue(true),
    findVerificationState: jest.fn(),
  };
  const mailer = {
    enabled: mailerEnabled,
    appUrl: (p: string) => `http://app${p}`,
    send: jest.fn().mockResolvedValue(undefined),
  };
  const service = new EmailVerificationService(
    links as never,
    users as never,
    mailer,
  );
  return { service, users, mailer };
}
const USER = {
  id: '6730c5f1e4b0a1b2c3d4e5f6',
  name: 'Mona',
  email: 'mona@example.com',
};

describe('EmailVerificationService (ACC-02)', () => {
  it('flags the account and emails a link with a token', async () => {
    const { service, users, mailer } = setup();
    const token = await service.issue(USER);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(users.requireEmailVerification).toHaveBeenCalledWith(USER.id);
    expect((mailer.send.mock.calls[0] as [{ text: string }])[0].text).toContain(
      `/verify-email?token=${token}`,
    );
  });

  it('does nothing without SMTP, so nobody is blocked', async () => {
    const { service, users } = setup(false);
    expect(await service.issue(USER)).toBeNull();
    expect(users.requireEmailVerification).not.toHaveBeenCalled();
  });

  it('verifies once, then rejects the same link', async () => {
    const { service, users } = setup();
    const token = (await service.issue(USER)) as string;
    await service.verify(token);
    expect(users.markEmailVerified).toHaveBeenCalledWith(
      USER.id,
      expect.any(Date),
    );
    await expect(service.verify(token)).rejects.toBeInstanceOf(AppException);
  });

  it('rejects an expired link and a malformed token', async () => {
    const { service } = setup();
    const token = (await service.issue(
      USER,
      new Date('2026-01-01T00:00:00Z'),
    )) as string;
    await expect(
      service.verify(token, new Date('2026-01-03T00:00:00Z')),
    ).rejects.toBeInstanceOf(AppException);
    await expect(service.verify('short')).rejects.toBeInstanceOf(AppException);
  });

  it.each([
    [null, 404],
    [{ ...USER, verified: true }, 409],
  ])('resend refuses %j with %i', async (state, status) => {
    const { service, users } = setup();
    users.findVerificationState.mockResolvedValue(state);
    await expect(service.resend(USER.id)).rejects.toMatchObject({ status });
  });

  it('resend answers 503 when SMTP is off', async () => {
    const { service, users } = setup(false);
    users.findVerificationState.mockResolvedValue({ ...USER, verified: false });
    await expect(service.resend(USER.id)).rejects.toMatchObject({
      status: 503,
    });
  });
});

describe('assertEmailVerified (ACC-02)', () => {
  it('blocks only an unverified account with 403 EMAIL_NOT_VERIFIED', () => {
    expect(() =>
      assertEmailVerified({ id: 'a', role: Role.User }),
    ).not.toThrow();
    expect(() =>
      assertEmailVerified({ id: 'a', role: Role.User, emailUnverified: true }),
    ).toThrow(
      expect.objectContaining({
        status: 403,
        code: 'EMAIL_NOT_VERIFIED',
      }) as never,
    );
  });
});
