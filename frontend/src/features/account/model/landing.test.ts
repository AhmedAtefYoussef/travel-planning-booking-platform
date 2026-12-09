import { describe, expect, it } from 'vitest';
import { landingAfterLogin, returnPath } from './landing';

describe('returnPath (ACC-04, ACC-10)', () => {
  it('returns a guest to the page they wanted, with its query', () => {
    expect(returnPath('/bookings?page=2', 'USER')).toBe('/bookings?page=2');
    expect(returnPath('/hotels/abc?checkIn=2027-01-01', 'USER')).toBe(
      '/hotels/abc?checkIn=2027-01-01',
    );
  });

  it("falls back to the role's home page without a next path", () => {
    expect(returnPath(null, 'USER')).toBe('/');
    expect(returnPath(undefined, 'ADMIN')).toBe('/admin');
    expect(returnPath('', 'AIRLINE_MODERATOR')).toBe('/moderator/airline');
    expect(returnPath(null, 'HOTEL_MODERATOR')).toBe('/moderator/hotel');
  });

  it("prefers the API's homePath over the built-in table", () => {
    expect(returnPath(null, 'ADMIN', '/admin')).toBe('/admin');
  });

  it('never leaves the site (open redirect)', () => {
    for (const evil of [
      'https://evil.example/steal',
      '//evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      // ACC-10: dot segments that normalise to a protocol-relative URL.
      '/.//evil.example',
      '/..//evil.example',
      '/%2e//evil.example',
      '/a/..//evil.example',
    ]) {
      expect(returnPath(evil, 'USER')).toBe('/');
    }
    expect(returnPath(null, 'USER', 'https://evil.example')).toBe('/');
  });

  it('does not send a role to a section it may not open', () => {
    expect(returnPath('/admin/accounts', 'USER')).toBe('/');
    expect(returnPath('/bookings', 'ADMIN')).toBe('/admin');
    expect(returnPath('/moderator/hotel', 'AIRLINE_MODERATOR')).toBe(
      '/moderator/airline',
    );
  });

  it('does not return to the login, register or refresh pages', () => {
    expect(returnPath('/login?next=/bookings', 'USER')).toBe('/');
    expect(returnPath('/register', 'USER')).toBe('/');
    expect(returnPath('/session/refresh?next=/x', 'ADMIN')).toBe('/admin');
  });
});

describe('landingAfterLogin (ACC-07a, ACC-13)', () => {
  it('goes to the target when no password change is pending', () => {
    expect(
      landingAfterLogin({
        next: '/bookings',
        role: 'USER',
        homePath: '/',
        mustChangePassword: false,
      }),
    ).toBe('/bookings');
  });

  it('sends a temporary password to the change page first', () => {
    expect(
      landingAfterLogin({
        next: null,
        role: 'HOTEL_MODERATOR',
        homePath: '/moderator/hotel',
        mustChangePassword: true,
      }),
    ).toBe('/account/change-password');
  });

  it("ignores the API's homePath while the change is pending: it is the change page itself", () => {
    const pending = {
      role: 'HOTEL_MODERATOR',
      homePath: '/account/change-password',
      mustChangePassword: true,
    } as const;
    expect(landingAfterLogin({ next: null, ...pending })).toBe(
      '/account/change-password',
    );
    // Their own home page is where the change ends up anyway, so it needs no next.
    expect(landingAfterLogin({ next: '/moderator/hotel', ...pending })).toBe(
      '/account/change-password',
    );
  });

  it('never continues to the change page itself, so the form is not shown twice', () => {
    expect(returnPath('/account/change-password', 'HOTEL_MODERATOR')).toBe(
      '/moderator/hotel',
    );
    expect(returnPath('/account/change-password?next=%2Fx', 'USER')).toBe('/');
  });

  it('keeps the wanted page for after the forced change', () => {
    expect(
      landingAfterLogin({
        next: '/bookings?page=2',
        role: 'USER',
        mustChangePassword: true,
      }),
    ).toBe('/account/change-password?next=%2Fbookings%3Fpage%3D2');
  });
});
