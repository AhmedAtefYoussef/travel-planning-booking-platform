import 'server-only';
import { redirect } from 'next/navigation';
import { serverApi } from '@/shared/api/server';
import type { Schemas, UserProfile } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';

export type Currency = Schemas['CurrencyDto'];

export type ProfileData = {
  profile: UserProfile;
  currencies: Currency[];
};

export type LoadResult<T> =
  { ok: true; data: T } | { ok: false; status: number };

/** An expired access cookie goes through the session refresh flow and comes back (ACC-10). */
function refreshSession(returnTo: string): never {
  redirect(
    `${ROUTES.sessionRefresh}?${new URLSearchParams({ next: returnTo })}`,
  );
}

/** redirect()/notFound() throw control-flow errors that must reach Next.js untouched. */
function isNextControlFlow(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'digest' in e &&
    typeof (e as { digest: unknown }).digest === 'string' &&
    (e as { digest: string }).digest.startsWith('NEXT_')
  );
}

/** Every supported currency; the list endpoint pages by 10 (GEN-05), so follow the pages. */
async function loadCurrencies(
  client: Awaited<ReturnType<typeof serverApi>>,
): Promise<Currency[]> {
  const all: Currency[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data } = await client.GET('/api/currencies', {
      params: { query: { page } },
    });
    if (!data) break;
    all.push(...(data.items as Currency[]));
    if (page >= data.totalPages) break;
  }
  return all;
}

/** ACC-09: the signed-in user's profile and the currencies they can choose from. */
export async function loadProfile(
  returnTo: string,
): Promise<LoadResult<ProfileData>> {
  try {
    const client = await serverApi();
    const { data, response } = await client.GET('/api/users/me');
    if (response.status === 401) refreshSession(returnTo);
    if (!data) return { ok: false, status: response.status };
    // The currency list only fills the dropdown; the page still works without it.
    const currencies = await loadCurrencies(client).catch(() => []);
    return { ok: true, data: { profile: data, currencies } };
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return { ok: false, status: 0 };
  }
}
