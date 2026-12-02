import { z } from 'zod';
import { todayInZone } from './cancellation';
import type { HotelBookingDetails, HotelReview } from './types';

export const REVIEW_TEXT_MAX = 1000;
export const RATINGS = [1, 2, 3, 4, 5] as const;

/** Spoken and visible name of each star value. */
export const RATING_LABELS: Readonly<Record<number, string>> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

export function starLabel(rating: number): string {
  return `${rating} ${rating === 1 ? 'star' : 'stars'}: ${RATING_LABELS[rating]}`;
}

export function ratingSummary(rating: number): string {
  return `Rated ${rating} out of 5`;
}

/** Same limits as the API (1-5 whole stars, optional text up to 1000); the API stays the authority. */
export const reviewFormSchema = z.object({
  rating: z
    .number()
    .int('Choose a whole number of stars.')
    .min(1, 'Choose a rating from 1 to 5 stars.')
    .max(5, 'Choose a rating from 1 to 5 stars.'),
  text: z
    .string()
    .max(
      REVIEW_TEXT_MAX,
      `Keep your review to ${REVIEW_TEXT_MAX} characters or fewer.`,
    ),
});

export type ReviewFormValues = z.input<typeof reviewFormSchema>;

export const EMPTY_REVIEW_VALUES: ReviewFormValues = { rating: 0, text: '' };

export function counterText(length: number): string {
  return `${length} / ${REVIEW_TEXT_MAX} characters`;
}

export interface CreateReviewBody {
  rating: number;
  text?: string;
}

export interface UpdateReviewBody {
  rating?: number;
  text?: string;
}

/** POST body: the text is left out when blank. */
export function toCreateBody(values: ReviewFormValues): CreateReviewBody {
  const text = values.text.trim();
  return text ? { rating: values.rating, text } : { rating: values.rating };
}

/** PATCH body with only the changed fields; null when nothing changed ("" removes the text). */
export function toUpdateBody(
  values: ReviewFormValues,
  current: Pick<HotelReview, 'rating' | 'text'>,
): UpdateReviewBody | null {
  const body: UpdateReviewBody = {};
  if (values.rating !== current.rating) body.rating = values.rating;
  const text = values.text.trim();
  if (text !== current.text.trim()) body.text = text;
  return Object.keys(body).length > 0 ? body : null;
}

/**
 * Whether to show the review area (HTL-23): completed, or confirmed with the check-out day over in
 * the hotel's zone. The API decides (409 RESERVATION_NOT_COMPLETED); this only hides a form that
 * cannot work yet.
 */
export function canReviewStay(
  booking: Pick<HotelBookingDetails, 'status' | 'checkOut' | 'timeZone'>,
  now: Date,
): boolean {
  if (booking.status === 'COMPLETED') return true;
  return (
    booking.status === 'CONFIRMED' &&
    todayInZone(now, booking.timeZone) > booking.checkOut
  );
}

/** Message for a failed review request, by status and code (never by message text). */
export function reviewErrorMessage(
  status: number,
  code?: string,
  apiMessage?: string,
): string {
  if (code === 'RESERVATION_NOT_COMPLETED') {
    return 'You can review this stay once it is completed, after your check-out date.';
  }
  if (code === 'REVIEW_ALREADY_EXISTS') {
    return 'You have already reviewed this stay. Your review is shown instead.';
  }
  if (code === 'FORBIDDEN' || status === 403) {
    return 'Only the author can change this review.';
  }
  if (code === 'NOT_FOUND' || status === 404) {
    return 'We could not find this review. It may have been removed.';
  }
  if (status === 0) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (status === 429 || code === 'TOO_MANY_REQUESTS') {
    return 'Too many requests. Wait a moment and try again.';
  }
  if (status >= 500) {
    return 'Our servers had a problem. Please try again shortly.';
  }
  return apiMessage ?? 'Something went wrong. Please try again.';
}
