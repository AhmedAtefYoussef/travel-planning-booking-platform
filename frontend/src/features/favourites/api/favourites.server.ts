import 'server-only';
import { redirect } from 'next/navigation';
import { serverApi } from '@/shared/api/server';
import type { Page } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';
import { apiQuery, type Favourite, type ListParams } from '../model/favourites';

export type LoadResult<T> =
  { ok: true; data: T } | { ok: false; status: number };

function isNextControlFlow(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'digest' in e &&
    typeof (e as { digest: unknown }).digest === 'string' &&
    (e as { digest: string }).digest.startsWith('NEXT_')
  );
}

/** BON-02: one page (10) of the signed-in traveller's favourites, most recently saved first. */
export async function loadFavourites(
  params: ListParams,
  returnTo: string,
): Promise<LoadResult<Page<Favourite>>> {
  try {
    const client = await serverApi();
    const { data, response } = await client.GET('/api/favourites', {
      params: { query: apiQuery(params) },
    });
    if (response.status === 401) {
      redirect(
        `${ROUTES.sessionRefresh}?${new URLSearchParams({ next: returnTo })}`,
      );
    }
    if (!data) return { ok: false, status: response.status };
    return {
      ok: true,
      data: {
        items: (data.items ?? []) as Favourite[],
        page: data.page,
        limit: data.limit,
        total: data.total,
        totalPages: data.totalPages,
      },
    };
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return { ok: false, status: 0 };
  }
}
