import { describe, expect, it } from 'vitest';
import {
  describeCancellation,
  isHotelId,
  listHref,
  reviewsHref,
  reviewsPage,
  roomsPage,
  searchQuery,
  stayTime,
} from './details';

const ID = '6b086d10fcb9f2fbf4d641dd';

describe('hotel details helpers (HTL-02, HTL-24)', () => {
  it('accepts only Mongo ids as hotel ids', () => {
    expect(isHotelId(ID)).toBe(true);
    expect(isHotelId('nope')).toBe(false);
    expect(isHotelId(`${ID}0`)).toBe(false);
  });

  it('reads the reviews page, defaulting to 1', () => {
    expect(reviewsPage({ reviews: '3' })).toBe(3);
    for (const bad of [undefined, '0', '-1', 'x', '1.5'])
      expect(reviewsPage({ reviews: bad })).toBe(1);
  });

  it('keeps the search it came from and drops everything else', () => {
    expect(
      searchQuery({
        city: 'cairo',
        checkIn: '2028-03-10',
        checkOut: '2028-03-13',
        guests: '2',
        reviews: '4',
        junk: 'x',
      }),
    ).toBe('city=cairo&checkIn=2028-03-10&checkOut=2028-03-13&guests=2');
    expect(searchQuery({})).toBe('');
  });

  it('builds reviews page links that keep the search', () => {
    const params = { city: 'cairo', guests: '2', reviews: '2' };
    expect(reviewsHref(ID, params, 3)).toBe(
      `/hotels/${ID}?city=cairo&guests=2&reviews=3`,
    );
    expect(reviewsHref(ID, params, 1)).toBe(
      `/hotels/${ID}?city=cairo&guests=2`,
    );
    expect(reviewsHref(ID, {}, 1)).toBe(`/hotels/${ID}`);
  });

  it('keeps the other list page when paging one (HTL-15, HTL-24)', () => {
    const params = { city: 'cairo', roomsPage: '2', reviews: '3' };
    expect(roomsPage(params)).toBe(2);
    expect(listHref(ID, params, 'roomsPage', 1)).toBe(
      `/hotels/${ID}?city=cairo&reviews=3`,
    );
    expect(listHref(ID, params, 'reviews', 4)).toBe(
      `/hotels/${ID}?city=cairo&roomsPage=2&reviews=4`,
    );
  });
});

describe('cancellation policy in words (HTL-10)', () => {
  it('lists tiers from the most generous and ends with no refund', () => {
    expect(
      describeCancellation([
        { daysBefore: 3, refundPercent: 50 },
        { daysBefore: 14, refundPercent: 100 },
      ]),
    ).toEqual([
      'Cancel 14 days or more before check-in: 100% refund.',
      'Cancel 3 days or more before check-in: 50% refund.',
      'Cancel less than 3 days before check-in: no refund.',
    ]);
  });

  it('covers a check-in-day tier, decimals and singular days', () => {
    expect(
      describeCancellation([
        { daysBefore: 1, refundPercent: 12.5 },
        { daysBefore: 0, refundPercent: 0 },
      ]),
    ).toEqual([
      'Cancel 1 day or more before check-in: 12.5% refund.',
      'Cancel up to check-in day: no refund.',
    ]);
  });

  it('says cancellations are not refunded without tiers', () => {
    expect(describeCancellation([])).toEqual([
      'Cancellations are not refunded at this hotel.',
    ]);
  });
});

describe('check-in and check-out times (HTL-09)', () => {
  it('shows a set time and a note when unset', () => {
    expect(stayTime('14:00')).toBe('14:00');
    expect(stayTime(null)).toBe('Not set yet');
  });
});
