import { describe, expect, it } from 'vitest';
import {
  apiQuery,
  badgeText,
  listHref,
  notificationLink,
  parseListParams,
  timeAgo,
} from './notifications';

describe('notification list params (GEN-01, GEN-05)', () => {
  it('reads the filter and page from the URL', () => {
    expect(parseListParams({ filter: 'unread', page: '3' })).toEqual({
      filter: 'unread',
      page: 3,
    });
    expect(parseListParams({})).toEqual({ filter: 'all', page: 1 });
  });

  it('ignores anything unexpected', () => {
    expect(parseListParams({ filter: 'spam', page: '-2' })).toEqual({
      filter: 'all',
      page: 1,
    });
    expect(parseListParams({ page: '1.5' }).page).toBe(1);
    expect(parseListParams({ page: 'x' }).page).toBe(1);
    expect(parseListParams({ page: ['2', '9'] }).page).toBe(2);
  });

  it('builds short links and the API query (no page size)', () => {
    expect(listHref({ filter: 'all', page: 1 })).toBe('/account/notifications');
    expect(listHref({ filter: 'unread', page: 2 })).toBe(
      '/account/notifications?filter=unread&page=2',
    );
    expect(apiQuery({ filter: 'all', page: 4 })).toEqual({ page: 4 });
    expect(apiQuery({ filter: 'unread', page: 1 })).toEqual({
      page: 1,
      unread: true,
    });
  });
});

describe('badgeText', () => {
  it('hides zero and caps at 99+', () => {
    expect(badgeText(0)).toBeNull();
    expect(badgeText(-1)).toBeNull();
    expect(badgeText(Number.NaN)).toBeNull();
    expect(badgeText(7)).toBe('7');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
  });
});

describe('notificationLink', () => {
  it('keeps same-site paths only', () => {
    expect(notificationLink({ link: '/bookings/flights/abc' })).toBe(
      '/bookings/flights/abc',
    );
    expect(notificationLink({ link: 'https://evil.example' })).toBeNull();
    expect(notificationLink({ link: '//evil.example' })).toBeNull();
    expect(notificationLink({})).toBeNull();
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-03T12:00:00Z');
  it('describes the age in words', () => {
    expect(timeAgo('2026-12-03T11:59:40Z', now)).toBe('just now');
    expect(timeAgo('2026-12-03T11:55:00Z', now)).toBe('5 minutes ago');
    expect(timeAgo('2026-12-03T09:00:00Z', now)).toBe('3 hours ago');
    expect(timeAgo('2026-12-02T10:00:00Z', now)).toBe('yesterday');
    expect(timeAgo('2026-11-19T12:00:00Z', now)).toBe('2 weeks ago');
    expect(timeAgo('not a date', now)).toBe('');
  });
});
