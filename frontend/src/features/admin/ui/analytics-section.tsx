import { loadAdminAnalytics } from '../api/admin-lists.server';
import { parseAnalyticsQuery } from '../model/analytics-filters';
import type { RawQuery } from '../model/search-params';
import { AnalyticsView } from './analytics-view';

/** Reads the admin analytics per request for the URL's filters; render it inside <Suspense>. */
export async function AdminAnalyticsSection({ query }: { query: RawQuery }) {
  const parsed = parseAnalyticsQuery(query);
  const result = await loadAdminAnalytics(parsed.apiFilters);
  return <AnalyticsView query={parsed} result={result} />;
}
