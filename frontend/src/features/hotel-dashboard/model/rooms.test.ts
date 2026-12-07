import { describe, expect, it } from 'vitest';
import {
  newRoomSchema,
  roomDetailsSchema,
  toMajorText,
  toRange,
  toRoomNumbers,
  validateRange,
} from './rooms';

describe('room rules (HTL-03, HTL-05)', () => {
  const valid = {
    number: '201',
    type: 'Double',
    beds: '1',
    maxOccupancy: '2',
    price: '120.50',
  };

  it('turns the form into the API numbers, the price in minor units', () => {
    const v = newRoomSchema.parse(valid);
    expect(v.number).toBe('201');
    expect(toRoomNumbers(v, 'USD')).toEqual({
      beds: 1,
      maxOccupancy: 2,
      priceMinor: 12050,
    });
  });

  it('mirrors the API limits', () => {
    const paths = (over: Partial<typeof valid>) =>
      newRoomSchema
        .safeParse({ ...valid, ...over })
        .error?.issues.map((i) => i.path[0]);
    expect(paths({ number: '' })).toEqual(['number']);
    expect(paths({ number: 'x'.repeat(31) })).toEqual(['number']);
    expect(paths({ type: 'D' })).toEqual(['type']);
    expect(paths({ beds: '0' })).toEqual(['beds']);
    expect(paths({ beds: '21' })).toEqual(['beds']);
    expect(paths({ maxOccupancy: '51' })).toEqual(['maxOccupancy']);
    expect(paths({ price: '0' })).toEqual(['price']);
    expect(paths({ price: 'abc' })).toEqual(['price']);
    expect(roomDetailsSchema.safeParse(valid).success).toBe(true);
  });

  it('shows a stored price the way it would be typed', () => {
    expect(toMajorText(12000, 'USD')).toBe('120.00');
    expect(toMajorText(500, 'JPY')).toBe('500');
  });
});

describe('date ranges (HTL-04, HTL-06)', () => {
  const today = '2028-03-01';

  it('accepts a future range and builds the API item', () => {
    const range = { checkIn: '2028-03-10', checkOut: '2028-03-20' };
    expect(validateRange(range, today)).toEqual({});
    expect(toRange(range)).toEqual({ from: '2028-03-10', to: '2028-03-20' });
  });

  it('refuses missing, backwards, past and too-long ranges', () => {
    expect(validateRange({ checkIn: '', checkOut: '' }, today)).toEqual({
      checkIn: expect.any(String),
      checkOut: expect.any(String),
    });
    expect(
      validateRange({ checkIn: '2028-03-10', checkOut: '2028-03-10' }, today)
        .checkOut,
    ).toMatch(/after the first night/);
    expect(
      validateRange({ checkIn: '2028-02-01', checkOut: '2028-03-01' }, today)
        .checkOut,
    ).toMatch(/after today/);
    expect(
      validateRange({ checkIn: '2028-03-02', checkOut: '2029-03-04' }, today)
        .checkOut,
    ).toMatch(/at most 366/);
  });
});
