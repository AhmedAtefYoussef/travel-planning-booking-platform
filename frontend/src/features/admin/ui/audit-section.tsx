import { loadAuditLogs } from '../api/admin-lists.server';
import { parseAuditQuery } from '../model/audit-filters';
import type { RawQuery } from '../model/search-params';
import { AuditView } from './audit-view';

/** Reads the audit log per request for the URL's filters; render it inside <Suspense>. */
export async function AdminAuditSection({ query }: { query: RawQuery }) {
  const parsed = parseAuditQuery(query);
  const result = await loadAuditLogs(parsed.apiFilters, parsed.page);
  return <AuditView query={parsed} result={result} />;
}
