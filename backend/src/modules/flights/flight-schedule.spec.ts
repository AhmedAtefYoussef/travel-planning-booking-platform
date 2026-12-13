import { ValidationFailedException } from '../../common/errors/app.exception';
import { buildCabinChange } from './cabin-change';
import { localDateAt, resolveSchedule, wallClock } from './flight-schedule';

const cai = { iataCode: 'CAI', timeZone: 'Africa/Cairo' } as never;
const lon = { iataCode: 'LHR', timeZone: 'Europe/London' } as never;
const now = new Date('2030-01-01T00:00:00Z');

describe('resolveSchedule (FLT-03, ADR-0004)', () => {
  const base = {
    fromCode: 'CAI',
    toCode: 'LHR',
    from: cai,
    to: lon,
    departureLocal: '2030-06-01T10:00',
    arrivalLocal: '2030-06-01T14:00',
  };

  it('converts local wall times to UTC with each airport zone', () => {
    const r = resolveSchedule(base, now);
    expect(r.departureUtc.toISOString()).toBe('2030-06-01T07:00:00.000Z');
    expect(r.arrivalUtc.toISOString()).toBe('2030-06-01T13:00:00.000Z');
  });

  it('reports every problem at once', () => {
    try {
      resolveSchedule(
        {
          ...base,
          toCode: 'CAI',
          to: null,
          departureLocal: '2020-01-01T10:00',
        },
        now,
      );
      fail('expected a validation error');
    } catch (e) {
      const fields = (e as ValidationFailedException).fieldErrors?.map(
        (f) => f.field,
      );
      expect(fields).toEqual(['to', 'to', 'departureLocal']);
    }
  });

  it('rejects arrival not after departure and a DST gap time', () => {
    expect(() =>
      resolveSchedule({ ...base, arrivalLocal: '2030-06-01T08:00' }, now),
    ).toThrow(ValidationFailedException);
    expect(() =>
      resolveSchedule(
        { ...base, to: lon, arrivalLocal: '2030-03-31T01:30' },
        now,
      ),
    ).toThrow(ValidationFailedException);
  });
});

describe('wallClock / localDateAt', () => {
  it('formats at the airport zone', () => {
    const d = new Date('2030-06-01T22:30:00Z');
    expect(wallClock(d, 'Africa/Cairo')).toBe('2030-06-02T01:30');
    expect(localDateAt(d, 'Africa/Cairo')).toBe('2030-06-02');
  });
});

describe('buildCabinChange (FLT-04/05)', () => {
  const cabin = { _id: 'c1', totalSeats: 10 };

  it('moves seatsAvailable by the delta and guards the old total', () => {
    const c = buildCabinChange({ totalSeats: 7 }, cabin);
    expect(c.update.$inc).toEqual({ 'cabins.$.seatsAvailable': -3 });
    expect(c.elem).toEqual({
      _id: 'c1',
      totalSeats: 10,
      seatsAvailable: { $gte: 3 },
    });
  });

  it('has an empty $set when nothing changes', () => {
    const c = buildCabinChange({ totalSeats: 10 }, cabin);
    expect(Object.keys(c.update.$set)).toHaveLength(0);
  });
});
