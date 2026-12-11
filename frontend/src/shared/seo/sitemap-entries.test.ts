import { describe, expect, it } from 'vitest';
import {
  PRIVATE_PATH_PREFIXES,
  buildRobots,
  buildSitemap,
} from './sitemap-entries';

const SITE = 'https://travel.example.com/';

describe('buildSitemap', () => {
  it('lists the public pages with the origin and no trailing slash doubling', () => {
    const urls = buildSitemap({ siteUrl: SITE }).map((e) => e.url);
    expect(urls).toEqual([
      'https://travel.example.com/',
      'https://travel.example.com/flights',
      'https://travel.example.com/hotels',
      'https://travel.example.com/itineraries',
      'https://travel.example.com/blog',
    ]);
  });

  it('adds posts and public itineraries with their dates, encoded and without duplicates', () => {
    const entries = buildSitemap({
      siteUrl: SITE,
      posts: [
        { id: 'p1', publishedAt: '2026-11-15T10:15:00.000Z' },
        { id: 'p1', publishedAt: '2026-11-15T10:15:00.000Z' },
        { id: 'a b' },
      ],
      itineraries: [{ id: 'i1', updatedAt: 'not a date' }],
    });
    const byUrl = new Map(entries.map((e) => [e.url, e]));
    expect(
      byUrl.get('https://travel.example.com/blog/p1')?.lastModified,
    ).toEqual(new Date('2026-11-15T10:15:00.000Z'));
    expect(byUrl.has('https://travel.example.com/blog/a%20b')).toBe(true);
    expect(entries.filter((e) => e.url.endsWith('/blog/p1'))).toHaveLength(1);
    const itinerary = byUrl.get('https://travel.example.com/itineraries/i1');
    expect(itinerary).toBeDefined();
    expect(itinerary?.lastModified).toBeUndefined();
  });

  it('never lists a private area', () => {
    const urls = buildSitemap({
      siteUrl: SITE,
      posts: [{ id: 'p1' }],
      itineraries: [{ id: 'i1' }],
    }).map((e) => new URL(e.url).pathname);
    for (const prefix of PRIVATE_PATH_PREFIXES)
      expect(urls.some((p) => p === prefix || p.startsWith(`${prefix}/`))).toBe(
        false,
      );
  });
});

describe('buildRobots', () => {
  it('allows the site, blocks private areas and links the sitemap', () => {
    const robots = buildRobots(SITE);
    expect(robots.sitemap).toBe('https://travel.example.com/sitemap.xml');
    const rule = Array.isArray(robots.rules) ? robots.rules[0]! : robots.rules;
    expect(rule.userAgent).toBe('*');
    expect(rule.allow).toBe('/');
    expect(rule.disallow).toEqual(
      expect.arrayContaining(['/account', '/admin', '/checkout', '/api']),
    );
  });
});
