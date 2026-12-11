import { describe, expect, it } from 'vitest';
import {
  favouriteLabel,
  hotelPath,
  listHref,
  parseListParams,
} from './favourites';

describe('favourites list params (BON-02)', () => {
  it('defaults to the first page of Hotels', () => {
    expect(parseListParams({})).toEqual({ tab: 'hotels', page: 1 });
  });

  it('reads the tab and page, ignoring anything unexpected', () => {
    expect(parseListParams({ tab: 'itineraries', page: '3' })).toEqual({
      tab: 'itineraries',
      page: 3,
    });
    expect(parseListParams({ tab: 'cars', page: '-2' })).toEqual({
      tab: 'hotels',
      page: 1,
    });
    expect(parseListParams({ tab: ['itineraries'], page: ['2'] })).toEqual({
      tab: 'itineraries',
      page: 2,
    });
    expect(parseListParams({ page: '1.5' }).page).toBe(1);
  });

  it('builds one canonical URL per tab and page', () => {
    expect(listHref({ tab: 'hotels', page: 1 })).toBe('/account/favourites');
    expect(listHref({ tab: 'itineraries', page: 1 })).toBe(
      '/account/favourites?tab=itineraries',
    );
    expect(listHref({ tab: 'hotels', page: 2 })).toBe(
      '/account/favourites?page=2',
    );
    expect(listHref({ tab: 'itineraries', page: 2 })).toBe(
      '/account/favourites?tab=itineraries&page=2',
    );
  });

  it('links a hotel and names the toggle', () => {
    expect(hotelPath('abc')).toBe('/hotels/abc');
    expect(favouriteLabel('Nile Hotel')).toBe('Save Nile Hotel to favourites');
  });
});
