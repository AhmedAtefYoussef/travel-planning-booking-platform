/** Browser calls for favourites (BON-02). Cookies only, through the shared client (ACC-19). */
import { api, unwrap } from '@/shared/api/client';
import {
  typeSegment,
  type Favourite,
  type FavouriteType,
} from '../model/favourites';

export function saveFavourite(
  type: FavouriteType,
  id: string,
): Promise<Favourite> {
  return unwrap(
    api.PUT('/api/favourites/{type}/{id}', {
      params: { path: { type: typeSegment(type), id } },
    }),
  );
}

export async function removeFavourite(
  type: FavouriteType,
  id: string,
): Promise<void> {
  await unwrap(
    api.DELETE('/api/favourites/{type}/{id}', {
      params: { path: { type: typeSegment(type), id } },
    }),
  );
}

/** Which of `ids` the signed-in user has saved. */
export async function fetchSavedIds(
  type: FavouriteType,
  ids: string[],
): Promise<string[]> {
  const res = await unwrap(
    api.GET('/api/favourites/saved', {
      params: { query: { type, ids: ids.join(',') } },
    }),
  );
  return res.ids;
}
