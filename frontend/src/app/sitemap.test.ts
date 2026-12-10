import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/config/env', () => ({
  readServerEnv: () => ({ SITE_URL: 'https://trips.example' }),
}));
vi.mock('@/shared/seo/public-urls.server', () => ({
  STATIC_PUBLIC_PATHS: ['/', '/flights', '/hotels', '/itineraries', '/blog'],
  loadPublicContentUrls: async () => [
    { path: '/blog/p1', lastModified: new Date('2026-11-01T00:00:00.000Z') },
    { path: '/authors/u1' },
  ],
}));

import robots from './robots';
import sitemap from './sitemap';

describe('GEN-15 sitemap.xml', () => {
  it('lists the static public pages and the public content with absolute URLs', async () => {
    const entries = await sitemap();
    expect(entries.map((e) => e.url)).toEqual([
      'https://trips.example/',
      'https://trips.example/flights',
      'https://trips.example/hotels',
      'https://trips.example/itineraries',
      'https://trips.example/blog',
      'https://trips.example/blog/p1',
      'https://trips.example/authors/u1',
    ]);
    expect(entries[5].lastModified).toEqual(
      new Date('2026-11-01T00:00:00.000Z'),
    );
    expect(entries[6]).not.toHaveProperty('lastModified');
  });

  it('never lists a private area', async () => {
    const urls = (await sitemap()).map((e) => e.url).join('\n');
    expect(urls).not.toMatch(
      /\/(admin|moderator|account|bookings|checkout|session)\b|\/(itineraries|blog)\/mine/,
    );
  });
});

describe('GEN-15 robots.txt', () => {
  it('blocks the private areas and points at the sitemap', () => {
    const result = robots();
    expect(result.sitemap).toBe('https://trips.example/sitemap.xml');
    const rules = result.rules as { allow: string; disallow: string[] };
    expect(rules.allow).toBe('/');
    expect(rules.disallow).toEqual([
      '/admin',
      '/moderator',
      '/account',
      '/bookings',
      '/checkout',
      '/itineraries/mine',
      '/blog/mine',
      '/session',
    ]);
  });
});
