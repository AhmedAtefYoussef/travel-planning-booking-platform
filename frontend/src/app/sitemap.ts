import type { MetadataRoute } from 'next';
import { readServerEnv } from '@/shared/config/env';
import {
  type PublicUrl,
  loadPublicContentUrls,
  STATIC_PUBLIC_PATHS,
} from '@/shared/seo/public-urls.server';

/**
 * GEN-15 (brief section 9): /sitemap.xml lists the public pages and, from the public API without
 * cookies, every published post, its author and every public itinerary. The data is cached and
 * regenerated hourly (see loadPublicContentUrls), so it is prerendered rather than built per request.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = readServerEnv().SITE_URL;
  const content = await loadPublicContentUrls();
  const all: PublicUrl[] = [
    ...STATIC_PUBLIC_PATHS.map((path) => ({ path })),
    ...content,
  ];
  return all.map(({ path, lastModified }) => ({
    url: `${origin}${path}`,
    ...(lastModified ? { lastModified } : {}),
  }));
}
