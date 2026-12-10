import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { serverApi } from '@/shared/api/server';
import type { Page, Schemas } from '@/shared/api/types';

export type HotelDetails = Schemas['HotelDetailsDto'];
export type HotelReview = Schemas['ReviewDto'];
export type HotelReviews = Page<HotelReview> & Schemas['HotelRatingDto'];

/** Thrown for anything but "no such hotel", so the route's error boundary offers a retry. */
function unavailable(what: string): never {
  throw new Error(`Could not load ${what}. Please try again.`);
}

/**
 * HTL-02 profile: photos, amenities, check-in/check-out times (HTL-09), cancellation tiers (HTL-10)
 * and the rating. Public and per request: a hotel can be edited or deactivated at any time.
 * Returns null for an unknown or deactivated hotel (the API answers 404 for both, ACC-15).
 */
export const getHotelDetails = cache(async function getHotelDetails(
  hotelId: string,
): Promise<HotelDetails | null> {
  await connection();
  const api = await serverApi();
  const { data, response } = await api
    .GET('/api/hotels/{id}', { params: { path: { id: hotelId } } })
    .catch(() => unavailable('this hotel'));
  if (data) return data;
  if (response.status === 404 || response.status === 400) return null;
  return unavailable('this hotel');
});

/** HTL-24 rating summary and visible reviews, newest first, 10 per page (GEN-05). */
export async function getHotelReviews(
  hotelId: string,
  page: number,
): Promise<HotelReviews | null> {
  await connection();
  const api = await serverApi();
  const { data, response } = await api
    .GET('/api/hotels/{id}/reviews', {
      params: { path: { id: hotelId }, query: { page } },
    })
    .catch(() => unavailable('the reviews'));
  if (data) return data as HotelReviews;
  if (response.status === 404) return null;
  return unavailable('the reviews');
}
