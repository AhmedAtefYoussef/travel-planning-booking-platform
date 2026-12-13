import 'server-only';
import { loadMyItineraries } from '@/features/itineraries/server';
import type { ItineraryOption } from '../model/editor';

/** At most this many pages of 10 are read, so one author can never make the editor slow. */
const MAX_PAGES = 10;

/**
 * BLG-13: the author's PUBLIC itineraries, which are the only ones a post may show (every reader can
 * open them). Read per request with the author's cookies through the itineraries feature's loader
 * (ITN-03). If the list cannot be loaded the picker is simply empty: attaching is optional.
 */
export async function loadMyPublicItineraries(): Promise<ItineraryOption[]> {
  const options: ItineraryOption[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await loadMyItineraries(page);
    if (!result.ok) break;
    for (const it of result.data.items) {
      if (it.visibility === 'PUBLIC')
        options.push({ id: it.id, title: it.title });
    }
    if (page >= result.data.totalPages) break;
  }
  return options;
}
