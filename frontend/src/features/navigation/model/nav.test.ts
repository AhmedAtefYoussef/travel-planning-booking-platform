import { describe, expect, it } from 'vitest';
import { canAccess } from '@/features/auth';
import {
  FOOTER_GROUPS,
  PUBLIC_LINKS,
  accountLinks,
  isActive,
  roleLinks,
} from './nav';

describe('navigation per role (GEN-14, ACC-11)', () => {
  it('shows guests no private links', () => {
    expect(roleLinks(null)).toEqual([]);
  });

  it.each(['USER', 'ADMIN', 'AIRLINE_MODERATOR', 'HOTEL_MODERATOR'] as const)(
    'only links %s to sections the route guard lets it open',
    (role) => {
      const links = roleLinks(role);
      expect(links.length).toBeGreaterThan(0);
      for (const { href } of links) expect(canAccess(href, role)).toBe(true);
    },
  );

  it('adds Favourites to the traveller account menu only (BON-02)', () => {
    expect(accountLinks('USER').map((l) => l.label)).toEqual([
      'Profile',
      'Notifications',
      'Favourites',
      'Change password',
    ]);
    for (const role of [
      'ADMIN',
      'AIRLINE_MODERATOR',
      'HOTEL_MODERATOR',
    ] as const)
      expect(accountLinks(role).map((l) => l.label)).not.toContain(
        'Favourites',
      );
    for (const { href } of accountLinks('USER'))
      expect(canAccess(href, 'USER')).toBe(true);
    expect(isActive('/account/favourites', '/account')).toBe(false);
  });

  it('links a user to their own posts and drafts (BLG-03)', () => {
    expect(roleLinks('USER')).toContainEqual({
      href: '/blog/mine',
      label: 'My posts',
    });
    expect(roleLinks('ADMIN').map((l) => l.label)).not.toContain('My posts');
  });

  it('links a user to the post editor, marked only on its own page (GEN-14)', () => {
    expect(roleLinks('USER')).toContainEqual({
      href: '/blog/mine/new',
      label: 'Write a post',
    });
    expect(roleLinks('ADMIN').map((l) => l.label)).not.toContain(
      'Write a post',
    );
    expect(isActive('/blog/mine/new', '/blog/mine/new')).toBe(true);
    expect(isActive('/blog/mine/new', '/blog/mine')).toBe(false);
    expect(isActive('/blog/mine/42/edit', '/blog/mine')).toBe(true);
  });

  it('marks the current section active without false prefix matches', () => {
    expect(isActive('/bookings/123', '/bookings')).toBe(true);
    expect(isActive('/bookingsx', '/bookings')).toBe(false);
    expect(isActive('/flights', '/')).toBe(false);
    expect(isActive('/', '/')).toBe(true);
  });

  it('marks only the most specific section when menu links are nested', () => {
    expect(isActive('/itineraries/mine/42', '/itineraries/mine')).toBe(true);
    expect(isActive('/itineraries/mine/42', '/itineraries')).toBe(false);
    expect(isActive('/itineraries/abc', '/itineraries')).toBe(true);
    expect(isActive('/account/notifications', '/account')).toBe(false);
    expect(isActive('/account', '/account')).toBe(true);
  });
});

describe('footer site map (GEN-14)', () => {
  it('groups every public link exactly once under a heading', () => {
    const hrefs = FOOTER_GROUPS.flatMap((g) => g.links.map((l) => l.href));
    for (const { href } of PUBLIC_LINKS) {
      expect(hrefs.filter((h) => h === href)).toHaveLength(1);
    }
    for (const group of FOOTER_GROUPS) {
      expect(group.heading).not.toBe('');
      expect(group.links.length).toBeGreaterThan(0);
    }
  });

  it.each(['USER', 'ADMIN', 'AIRLINE_MODERATOR', 'HOTEL_MODERATOR'] as const)(
    'only lists account pages that %s may open',
    (role) => {
      const account = FOOTER_GROUPS.find((g) => g.heading === 'Your account');
      for (const { href } of account?.links ?? []) {
        expect(canAccess(href, role)).toBe(true);
      }
    },
  );
});
