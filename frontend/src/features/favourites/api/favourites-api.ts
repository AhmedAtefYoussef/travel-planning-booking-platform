/** Browser calls for favourites (BON-02). Cookies only, through the shared client (ACC-19). */
import { api, unwrap } from '@/shared/api/client';
import type { FavouriteType } from '../model/favourites';

/** Ids the signed-in user saved, of one type (for the heart toggles). */
export async function fetchFavouriteIds(
  type: FavouriteType,
): Promise<string[]> {
  const { ids } = await unwrap(
    api.GET('/api/favourites/ids', { params: { query: { type } } }),
  );
  return ids;
}

/** Idempotent add. */
export function addFavourite(type: FavouriteType, targetId: string) {
  return unwrap(
    api.PUT('/api/favourites/{type}/{targetId}', {
      params: { path: { type, targetId } },
    }),
  );
}

/** Idempotent remove. */
export function removeFavourite(type: FavouriteType, targetId: string) {
  return unwrap(
    api.DELETE('/api/favourites/{type}/{targetId}', {
      params: { path: { type, targetId } },
    }),
  );
}
