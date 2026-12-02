import { describe, expect, it } from 'vitest';
import {
  REVIEW_TEXT_MAX,
  canReviewStay,
  counterText,
  ratingSummary,
  reviewErrorMessage,
  reviewFormSchema,
  starLabel,
  toCreateBody,
  toUpdateBody,
} from './review';

describe('reviewFormSchema', () => {
  it('accepts 1-5 stars with or without text', () => {
    expect(reviewFormSchema.safeParse({ rating: 5, text: '' }).success).toBe(
      true,
    );
    expect(reviewFormSchema.safeParse({ rating: 1, text: 'ok' }).success).toBe(
      true,
    );
  });

  it.each([0, 6, 2.5])('rejects rating %s', (rating) => {
    expect(reviewFormSchema.safeParse({ rating, text: '' }).success).toBe(
      false,
    );
  });

  it('asks for a rating when none is chosen', () => {
    const result = reviewFormSchema.safeParse({ rating: 0, text: '' });
    expect(result.error?.issues[0].message).toBe(
      'Choose a rating from 1 to 5 stars.',
    );
  });

  it('limits the text to 1000 characters', () => {
    const ok = 'a'.repeat(REVIEW_TEXT_MAX);
    expect(reviewFormSchema.safeParse({ rating: 3, text: ok }).success).toBe(
      true,
    );
    const tooLong = reviewFormSchema.safeParse({ rating: 3, text: `${ok}a` });
    expect(tooLong.success).toBe(false);
    expect(tooLong.error?.issues[0].message).toContain('1000');
  });
});

describe('labels', () => {
  it('names stars and the counter', () => {
    expect(starLabel(1)).toBe('1 star: Poor');
    expect(starLabel(4)).toBe('4 stars: Very good');
    expect(ratingSummary(4)).toBe('Rated 4 out of 5');
    expect(counterText(12)).toBe('12 / 1000 characters');
  });
});

describe('toCreateBody', () => {
  it('trims the text and leaves it out when blank', () => {
    expect(toCreateBody({ rating: 4, text: '  nice  ' })).toEqual({
      rating: 4,
      text: 'nice',
    });
    expect(toCreateBody({ rating: 4, text: '   ' })).toEqual({ rating: 4 });
  });
});

describe('toUpdateBody', () => {
  const current = { rating: 4, text: 'nice' };

  it('sends only the changed fields', () => {
    expect(toUpdateBody({ rating: 5, text: 'nice' }, current)).toEqual({
      rating: 5,
    });
    expect(toUpdateBody({ rating: 4, text: 'nicer' }, current)).toEqual({
      text: 'nicer',
    });
  });

  it('sends an empty text to remove it', () => {
    expect(toUpdateBody({ rating: 4, text: '' }, current)).toEqual({
      text: '',
    });
  });

  it('is null when nothing changed', () => {
    expect(toUpdateBody({ rating: 4, text: ' nice ' }, current)).toBeNull();
  });
});

describe('canReviewStay', () => {
  const now = new Date('2027-06-10T12:00:00.000Z');
  const stay = (status: string, checkOut: string) => ({
    status: status as 'CONFIRMED',
    checkOut,
    timeZone: 'UTC',
  });

  it('is true for a completed stay', () => {
    expect(canReviewStay(stay('COMPLETED', '2027-06-01'), now)).toBe(true);
  });

  it('is true for a confirmed stay after its check-out day', () => {
    expect(canReviewStay(stay('CONFIRMED', '2027-06-09'), now)).toBe(true);
  });

  it('is false before the check-out day is over or for other statuses', () => {
    expect(canReviewStay(stay('CONFIRMED', '2027-06-10'), now)).toBe(false);
    expect(canReviewStay(stay('CANCELLED', '2027-01-01'), now)).toBe(false);
    expect(canReviewStay(stay('PENDING_PAYMENT', '2027-01-01'), now)).toBe(
      false,
    );
  });
});

describe('reviewErrorMessage', () => {
  it.each([
    [409, 'RESERVATION_NOT_COMPLETED', 'after your check-out'],
    [409, 'REVIEW_ALREADY_EXISTS', 'already reviewed'],
    [403, 'FORBIDDEN', 'Only the author'],
    [404, 'NOT_FOUND', 'could not find'],
    [0, undefined, 'could not reach'],
    [429, undefined, 'Too many'],
    [500, undefined, 'servers had a problem'],
    [418, undefined, 'Something went wrong'],
  ] as const)('%i %s', (status, code, text) => {
    expect(reviewErrorMessage(status, code)).toContain(text);
  });

  it('falls back to the API message', () => {
    expect(reviewErrorMessage(400, 'VALIDATION_FAILED', 'Bad input')).toBe(
      'Bad input',
    );
  });
});
