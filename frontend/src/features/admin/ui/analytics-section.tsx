import { loadAdminAnalytics } from '../api/admin-lists.server';
import { parseAnalyticsQuery } from '../model/analytics-filters';
import type { RawQuery } from '../model/search-params';
import { AnalyticsView } from './analytics-view';

/** Reads the admin analytics per request for the URL's period (BON-01); render it inside <Suspense>. */
export async function AdminAnalyticsSection({ query }: { query: RawQuery }) {
  const parsed = parseAnalyticsQuery(
    query,
    new Date().toISOString().slice(0, 10),
  );
  const result = parsed.rangeError
    ? null
    : await loadAdminAnalytics(parsed.period);
  return <AnalyticsView query={parsed} result={result} />;
}
