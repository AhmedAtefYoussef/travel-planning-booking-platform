import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Page } from '@/shared/api/types';
import type { FlightResult } from '../api/search.server';
import type { FlightSearch } from '../model/search-params';
import { SearchResults } from './search-results';

const search: FlightSearch = {
  trip: 'oneway',
  from: 'CAI',
  to: 'DXB',
  depart: '2028-03-10',
  return: '',
  adults: 1,
  children: 0,
  infants: 0,
  cabin: '',
  minPrice: '',
  maxPrice: '',
  sort: 'price',
  page: 1,
  returnPage: 1,
};

const none: Page<FlightResult> = {
  items: [],
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
};

const renderEmpty = (over: Partial<FlightSearch>) =>
  render(
    <SearchResults
      search={{ ...search, ...over }}
      outbound={none}
      returns={null}
      currency="USD"
      chosen={{ out: null, ret: null }}
    />,
  );

describe('SearchResults empty state (FLT-11, GEN-04)', () => {
  it('suggests another date with no clear-filters link when nothing is refined', () => {
    renderEmpty({});
    expect(screen.getByText('No flights match')).toBeInTheDocument();
    expect(
      screen.getByText('Try another date or nearby airports.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Clear filters' }),
    ).not.toBeInTheDocument();
  });

  it('links to the same route and date without the cabin and price filters', () => {
    renderEmpty({ cabin: 'BUSINESS', minPrice: '100', maxPrice: '500' });
    const href = screen
      .getByRole('link', { name: 'Clear filters' })
      .getAttribute('href')!;
    const params = new URL(href, 'http://x').searchParams;
    expect(params.get('from')).toBe('CAI');
    expect(params.get('to')).toBe('DXB');
    expect(params.get('depart')).toBe('2028-03-10');
    expect(params.get('cabin')).toBeNull();
    expect(params.get('minPrice')).toBeNull();
    expect(params.get('maxPrice')).toBeNull();
  });
});
