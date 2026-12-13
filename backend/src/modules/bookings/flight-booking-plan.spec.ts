import type { BookableCabin } from '../../common/contracts';
import {
  latestToday,
  returnLegErrors,
  validatePassengers,
} from './flight-booking-plan';
import { PassengerType } from './schemas/flight-booking.schema';

const cabin = (over: Partial<BookableCabin> = {}): BookableCabin =>
  ({
    flightId: 'f1',
    cabinId: 'c1',
    flightNumber: 'HQ100',
    from: 'CAI',
    to: 'CDG',
    departureUtc: new Date('2030-06-01T08:00:00Z'),
    arrivalUtc: new Date('2030-06-01T12:00:00Z'),
    departureLocalDate: '2030-06-01',
    fareMinor: 10000,
    extraBaggage: { pricePerBagMinor: 500, maxExtraBagsPerPassenger: 2 },
    maxKgPerBag: 20,
    ...over,
  }) as BookableCabin;

const adult = (over: Record<string, unknown> = {}) =>
  ({
    type: PassengerType.Adult,
    firstName: 'A',
    lastName: 'B',
    dateOfBirth: '1990-01-01',
    documentNumber: 'p1',
    ...over,
  }) as never;

describe('flight booking plan rules', () => {
  const now = new Date('2030-01-01T00:00:00Z');

  it('accepts a coherent return flight and rejects a wrong-way or overlapping one', () => {
    const out = cabin();
    const back = cabin({
      from: 'CDG',
      to: 'CAI',
      departureUtc: new Date('2030-06-10T08:00:00Z'),
    });
    expect(returnLegErrors(out, back)).toEqual([]);
    expect(returnLegErrors(out, cabin())).toHaveLength(1);
    expect(returnLegErrors(out, undefined)).toEqual([]);
  });

  it('flags duplicate document numbers case-insensitively', () => {
    const { errors, counts } = validatePassengers(
      [adult(), adult({ documentNumber: 'P1' })],
      [cabin()],
      now,
    );
    expect(errors.map((e) => e.field)).toContain(
      'passengers[1].documentNumber',
    );
    expect(counts.adults).toBe(2);
  });

  it('checks extra-bag weight and per-flight limits', () => {
    const { errors } = validatePassengers(
      [adult({ extraBags: 3, extraBagsWeightKg: 30 })],
      [cabin()],
      now,
    );
    expect(errors[0].field).toBe('passengers[0].extraBags');
    const weight = validatePassengers(
      [adult({ extraBags: 1 })],
      [cabin()],
      now,
    );
    expect(weight.errors[0].message).toMatch(/total weight in kg/);
  });

  it('computes the latest date on Earth', () => {
    expect(latestToday(new Date('2030-01-01T12:00:00Z'))).toBe('2030-01-02');
  });
});
