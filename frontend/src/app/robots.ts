import type { MetadataRoute } from 'next';
import { readServerEnv } from '@/shared/config/env';

/** Private areas: signed-in pages, dashboards and the session refresh route. Never worth indexing. */
export const PRIVATE_PATHS = [
  '/admin',
  '/moderator',
  '/account',
  '/bookings',
  '/checkout',
  '/itineraries/mine',
  '/blog/mine',
  '/session',
] as const;

/** GEN-15 (brief section 9): /robots.txt keeps crawlers out of private pages and points at the sitemap. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: [...PRIVATE_PATHS] },
    sitemap: `${readServerEnv().SITE_URL}/sitemap.xml`,
  };
}
