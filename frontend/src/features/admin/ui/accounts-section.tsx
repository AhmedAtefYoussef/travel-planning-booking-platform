import {
  loadAdminAccounts,
  loadProviderNames,
} from '../api/admin-lists.server';
import { parseAccountsQuery } from '../model/accounts-filters';
import type { RawQuery } from '../model/search-params';
import { AccountsView } from './accounts-view';

/** Reads the admin accounts per request for the URL's filters; render it inside <Suspense>. */
export async function AdminAccountsSection({ query }: { query: RawQuery }) {
  const parsed = parseAccountsQuery(query);
  const result = await loadAdminAccounts(parsed.filters, parsed.page);
  const providerNames = result.ok
    ? await loadProviderNames(result.page.items)
    : {};
  return (
    <AccountsView
      query={parsed}
      result={result}
      providerNames={providerNames}
    />
  );
}
