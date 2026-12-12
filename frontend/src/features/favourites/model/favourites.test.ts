import { describe, expect, it } from 'vitest';
import {
  apiQuery,
  favouriteHref,
  favouriteName,
  listHref,
  parseListParams,
  typeSegment,
  type Favourite,
} from './favourites';

const base: Favourite = {
  id: 'f1',
  type: 'HOTEL',
  targetId: '6af0eaaec77901aa9f228660',
  savedAt: '2026-12-11T10:00:00.000Z',
  available: true,
  hotel: {
    name: 'Nile View',
    cityId: '1',
    countryCode: 'EG',
    averageRating: null,
  },
};

describe('favourites model (BON-02)', () => {
  it('reads the tab and page from the URL, falling back to everything, page 1', () => {
    expect(parseListParams({ filter: 'hotels', page: '2' })).toEqual({
      filter: 'hotels',
      page: 2,
    });
    expect(parseListParams({ filter: ['itineraries', 'x'] })).toEqual({
      filter: 'itineraries',
      page: 1,
    });
    expect(parseListParams({ filter: 'flights', page: '0' })).toEqual({
      filter: 'all',
      page: 1,
    });
    expect(parseListParams({ page: '1.5' }).page).toBe(1);
  });

  it('builds list links without defaults', () => {
    expect(listHref({ filter: 'all', page: 1 })).toBe('/account/favourites');
    expect(listHref({ filter: 'hotels', page: 3 })).toBe(
      '/account/favourites?filter=hotels&page=3',
    );
  });

  it('sends the API type only for a tab (GEN-05: page only otherwise)', () => {
    expect(apiQuery({ filter: 'all', page: 2 })).toEqual({ page: 2 });
    expect(apiQuery({ filter: 'hotels', page: 1 })).toEqual({
      page: 1,
      type: 'HOTEL',
    });
    expect(apiQuery({ filter: 'itineraries', page: 1 })).toEqual({
      page: 1,
      type: 'ITINERARY',
    });
  });

  it('links each item to its page and names it', () => {
    expect(typeSegment('HOTEL')).toBe('hotel');
    expect(typeSegment('ITINERARY')).toBe('itinerary');
    expect(favouriteHref(base)).toBe('/hotels/6af0eaaec77901aa9f228660');
    expect(favouriteHref({ type: 'ITINERARY', targetId: 'abc' })).toBe(
      '/itineraries/abc',
    );
    expect(favouriteName(base)).toBe('Nile View');
    expect(
      favouriteName({
        ...base,
        type: 'ITINERARY',
        hotel: undefined,
        itinerary: {
          title: 'Egypt',
          startDate: '2027-03-01',
          days: 3,
          countries: ['EG'],
        },
      }),
    ).toBe('Egypt');
    expect(favouriteName({ ...base, available: false, hotel: undefined })).toBe(
      'this hotel',
    );
  });
});
