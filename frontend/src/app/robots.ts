import type { MetadataRoute } from 'next';
import { readServerEnv } from '@/shared/config/env';
import { buildRobots } from '@/shared/seo/sitemap-entries';

/** SEO (brief section 9): public pages are crawlable, signed-in and role areas are not. */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(readServerEnv().SITE_URL);
}
