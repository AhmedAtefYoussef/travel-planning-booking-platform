import type { MetadataRoute } from 'next';
import { ROUTES } from '@/shared/config/routes';

/** Pages anyone can open without signing in (brief section 9). Private areas are left out. */
export const PUBLIC_STATIC_PATHS = [
  ROUTES.home,
  ROUTES.flights,
  ROUTES.hotels,
  ROUTES.itineraries,
  ROUTES.blog,
] as const;

/** Path prefixes crawlers must not visit: signed-in, role and API areas (ACC-11). */
export const PRIVATE_PATH_PREFIXES = [
  ROUTES.account,
  ROUTES.admin,
  ROUTES.bookings,
  '/checkout',
  '/moderator',
  ROUTES.myItineraries,
  ROUTES.myPosts,
  ROUTES.sessionRefresh,
  '/api',
] as const;

export type SitemapPost = { id: string; publishedAt?: string | null };
export type SitemapItinerary = { id: string; updatedAt?: string | null };

function toDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * The sitemap: the public pages plus every published post and public itinerary given. Ids are
 * encoded and duplicates dropped, so a repeated page of results cannot repeat a URL.
 */
export function buildSitemap(input: {
  siteUrl: string;
  posts?: readonly SitemapPost[];
  itineraries?: readonly SitemapItinerary[];
}): MetadataRoute.Sitemap {
  const origin = input.siteUrl.replace(/\/+$/, '');
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];
  const add = (path: string, lastModified?: Date) => {
    const url = path === ROUTES.home ? `${origin}/` : `${origin}${path}`;
    if (seen.has(url)) return;
    seen.add(url);
    entries.push(lastModified ? { url, lastModified } : { url });
  };

  for (const path of PUBLIC_STATIC_PATHS) add(path);
  for (const post of input.posts ?? [])
    add(
      `${ROUTES.blog}/${encodeURIComponent(post.id)}`,
      toDate(post.publishedAt),
    );
  for (const itinerary of input.itineraries ?? [])
    add(
      `${ROUTES.itineraries}/${encodeURIComponent(itinerary.id)}`,
      toDate(itinerary.updatedAt),
    );
  return entries;
}

/** robots.txt: allow the public site, keep private areas out, and point to the sitemap. */
export function buildRobots(siteUrl: string): MetadataRoute.Robots {
  const origin = siteUrl.replace(/\/+$/, '');
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: [...PRIVATE_PATH_PREFIXES] },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
