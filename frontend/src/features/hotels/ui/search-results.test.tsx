import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Page } from '@/shared/api/types';
import type { HotelResult } from '../api/search.server';
import type { HotelSearch } from '../model/search-params';
import { SearchResults } from './search-results';

const search: HotelSearch = {
  destination: 'city:cairo',
  checkIn: '2028-03-10',
  checkOut: '2028-03-13',
  guests: 2,
  rooms: 1,
  minPrice: '',
  maxPrice: '',
  minRating: '',
  sort: 'price',
  page: 99,
};

const hotel: HotelResult = {
  hotelId: '6b086d10fcb9f2fbf4d641dd',
  name: 'Demo Nile Hotel',
  cityId: 'cairo',
  countryCode: 'EG',
  starClass: 4,
  photo: null,
  averageRating: null,
  fromPricePerNightMinor: 12000,
  fromPriceMinor: 36000,
  freeRooms: 2,
} as HotelResult;

const page = (over: Partial<Page<HotelResult>>): Page<HotelResult> => ({
  items: [],
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
  ...over,
});

describe('SearchResults (HTL-11, GEN-05, GEN-16)', () => {
  it('says a page past the end is past the end, with a link to the last page', () => {
    render(
      <SearchResults
        search={search}
        results={page({ page: 99, total: 27, totalPages: 3 })}
        currency="USD"
      />,
    );
    expect(
      screen.getByText('This page is past the end of the results'),
    ).toBeInTheDocument();
    expect(screen.queryByText('No hotels match')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Go to the last page' }),
    ).toHaveAttribute('href', expect.stringContaining('page=3'));
  });

  it('says no hotels match when the search found none', () => {
    render(
      <SearchResults
        search={{ ...search, page: 1 }}
        results={page({})}
        currency="USD"
      />,
    );
    expect(screen.getByText('No hotels match')).toBeInTheDocument();
  });

  it('names the star class and links to the hotel with the search (HTL-02)', () => {
    render(
      <SearchResults
        search={{ ...search, page: 1 }}
        results={page({ items: [hotel], total: 1, totalPages: 1 })}
        currency="USD"
      />,
    );
    expect(
      screen.getByRole('img', { name: '4-star hotel' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'View Demo Nile Hotel' }),
    ).toHaveAttribute(
      'href',
      `/hotels/${hotel.hotelId}?city=cairo&checkIn=2028-03-10&checkOut=2028-03-13&guests=2`,
    );
  });
});
