import { describe, expect, it } from 'vitest';
import {
  toCreateTransportBody,
  toUpdateTransportBody,
  transportFormSchema,
  transportFormValues,
  type TransportCost,
  type TransportFormValues,
} from './transport';

const minorUnitsOf = (code: string) => (code === 'JPY' ? 0 : 2);
const schema = transportFormSchema(minorUnitsOf);
const valid: TransportFormValues = {
  dayId: 'd2',
  mode: 'TRAIN',
  fromCityId: 'cairo',
  toCityId: 'luxor',
  amount: '450',
  currency: 'EGP',
};
const cost: TransportCost = {
  id: 't1',
  itineraryId: 'i1',
  dayId: 'd2',
  mode: 'TRAIN',
  fromCityId: 'cairo',
  toCityId: 'luxor',
  amountMinor: 45000,
  currency: 'EGP',
  bookingId: null,
};

function errorsOf(values: Partial<TransportFormValues>) {
  const result = schema.safeParse({ ...valid, ...values });
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((i) => [String(i.path[0]), i.message]),
      );
}

describe('transportFormSchema (ITN-16)', () => {
  it('accepts a valid trip', () => {
    expect(errorsOf({})).toEqual({});
  });

  it('asks for both cities and for different ones', () => {
    expect(errorsOf({ fromCityId: '', toCityId: '' })).toEqual({
      fromCityId: 'Choose where you leave from.',
      toCityId: 'Choose where you are going.',
    });
    expect(errorsOf({ toCityId: 'cairo' })).toEqual({
      toCityId: 'Choose a different city from where you leave.',
    });
  });

  it("checks the amount against the currency's decimals", () => {
    expect(errorsOf({ amount: '12.5', currency: 'JPY' })).toEqual({
      amount: 'Enter a whole amount of 0 or more.',
    });
    expect(errorsOf({ amount: '-3' }).amount).toMatch(/up to 2 decimals/);
  });
});

describe('transport request bodies', () => {
  it('creates with minor units and every field', () => {
    expect(toCreateTransportBody(valid, minorUnitsOf)).toEqual({
      dayId: 'd2',
      mode: 'TRAIN',
      fromCityId: 'cairo',
      toCityId: 'luxor',
      amountMinor: 45000,
      currency: 'EGP',
    });
  });

  it('round-trips a saved trip and sends nothing when nothing changed', () => {
    const same = transportFormValues(cost, valid, minorUnitsOf);
    expect(same).toEqual({ ...valid, amount: '450.00' });
    expect(toUpdateTransportBody(same, cost, minorUnitsOf)).toBeNull();
  });

  it('updates only what changed, including the day', () => {
    const same = transportFormValues(cost, valid, minorUnitsOf);
    expect(
      toUpdateTransportBody(
        { ...same, dayId: 'd3', mode: 'BUS', toCityId: 'aswan' },
        cost,
        minorUnitsOf,
      ),
    ).toEqual({ dayId: 'd3', mode: 'BUS', toCityId: 'aswan' });
    expect(
      toUpdateTransportBody({ ...same, currency: 'USD' }, cost, minorUnitsOf),
    ).toEqual({ amountMinor: 45000, currency: 'USD' });
  });

  it('starts a new trip as a flight with no cities chosen', () => {
    expect(
      transportFormValues(
        undefined,
        { dayId: 'd1', currency: 'EUR' },
        minorUnitsOf,
      ),
    ).toEqual({
      dayId: 'd1',
      currency: 'EUR',
      mode: 'FLIGHT',
      fromCityId: '',
      toCityId: '',
      amount: '',
    });
  });
});
