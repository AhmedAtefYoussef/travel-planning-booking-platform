import type { MetadataRoute } from 'next';
import { readServerEnv } from '@/shared/config/env';
import { buildSitemap } from '@/shared/seo/sitemap-entries';
import { loadSitemapContent } from '@/shared/seo/sitemap-data.server';

/**
 * SEO (brief section 9): the public pages, published posts and public itineraries. If the API is
 * unreachable the sitemap still lists the static pages instead of failing.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = readServerEnv().SITE_URL;
  try {
    return buildSitemap({ siteUrl, ...(await loadSitemapContent()) });
  } catch {
    return buildSitemap({ siteUrl });
  }
}
