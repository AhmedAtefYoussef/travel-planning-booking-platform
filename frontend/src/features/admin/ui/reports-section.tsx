import { loadAdminReports } from '../api/admin-lists.server';
import { parseReportsQuery } from '../model/reports';
import type { RawQuery } from '../model/search-params';
import { ReportsView } from './reports-view';

/** Reads the reports per request for the URL's filters (GEN-10); render it inside <Suspense>. */
export async function AdminReportsSection({ query }: { query: RawQuery }) {
  const parsed = parseReportsQuery(query);
  const result = await loadAdminReports(parsed.filters, parsed.page);
  return <ReportsView query={parsed} result={result} />;
}
