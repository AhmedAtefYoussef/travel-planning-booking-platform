import { loadAdminProviders } from '../api/admin-lists.server';
import { parseProvidersQuery } from '../model/providers-filters';
import type { RawQuery } from '../model/search-params';
import { ProvidersView } from './providers-view';

/** Reads the admin providers per request for the URL's filters; render it inside <Suspense>. */
export async function AdminProvidersSection({ query }: { query: RawQuery }) {
  const parsed = parseProvidersQuery(query);
  const result = await loadAdminProviders(parsed.filters, parsed.page);
  return <ProvidersView query={parsed} result={result} />;
}
