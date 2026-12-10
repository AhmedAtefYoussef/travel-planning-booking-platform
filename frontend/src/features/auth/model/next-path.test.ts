import { describe, expect, it } from 'vitest';
import { isAuthPage, safeNextPath, signInPath, withNext } from './next-path';

describe('ACC-10 safeNextPath', () => {
  it('accepts a same-site path with query and hash', () => {
    expect(safeNextPath('/bookings?page=2#x')).toBe('/bookings?page=2#x');
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['absolute URL', 'https://evil.com'],
    ['protocol-relative URL', '//evil.com'],
    ['slash-backslash', '/\\evil.com'],
    ['double backslash', '\\\\evil'],
    ['javascript: URL', 'javascript:alert(1)'],
    ['relative path', 'bookings'],
    ['dot segment before //', '/.//evil.com'],
    ['dot-dot segment before //', '/..//evil.com'],
    ['encoded dot segment before //', '/%2e//evil.com'],
    ['dot-dot after a segment', '/a/..//evil.com'],
  ])('rejects %s', (_name, value) => {
    expect(safeNextPath(value)).toBe('/');
  });

  it('honours the fallback parameter', () => {
    expect(safeNextPath('https://evil.com', '/home')).toBe('/home');
    expect(safeNextPath(null, '/home')).toBe('/home');
  });
});

describe('ACC-10 withNext', () => {
  it('encodes the next path as a query parameter', () => {
    expect(withNext('/login', '/bookings?page=2')).toBe(
      '/login?next=%2Fbookings%3Fpage%3D2',
    );
  });

  it('replaces an unsafe next with the root path', () => {
    expect(withNext('/login', '//evil.com')).toBe('/login?next=%2F');
  });
});

describe('ACC-10 signInPath', () => {
  it('returns the guest to the page and query they were on', () => {
    expect(signInPath('/hotels/abc?checkIn=2027-01-01')).toBe(
      '/login?next=%2Fhotels%2Fabc%3FcheckIn%3D2027-01-01',
    );
    expect(signInPath('/blog/post-1#comments', '/register')).toBe(
      '/register?next=%2Fblog%2Fpost-1%23comments',
    );
  });

  it('gives the plain page for home, auth pages and unsafe input', () => {
    expect(signInPath('/')).toBe('/login');
    expect(signInPath(null)).toBe('/login');
    expect(signInPath('/login?next=/x')).toBe('/login');
    expect(signInPath('/register', '/register')).toBe('/register');
    expect(signInPath('/session/refresh?next=/b')).toBe('/login');
    expect(signInPath('https://evil.example/x')).toBe('/login');
  });
});

describe('ACC-10 isAuthPage', () => {
  it('matches the sign-in pages only', () => {
    expect(isAuthPage('/login')).toBe(true);
    expect(isAuthPage('/register?next=/x')).toBe(true);
    expect(isAuthPage('/session/refresh')).toBe(true);
    expect(isAuthPage('/loginx')).toBe(false);
    expect(isAuthPage('/account')).toBe(false);
  });
});
