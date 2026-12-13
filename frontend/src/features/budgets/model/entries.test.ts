import { describe, expect, it } from 'vitest';
import {
  MAX_AMOUNT_MINOR,
  NOTE_MAX,
  dayOptions,
  entryFormSchema,
  entryFormValues,
  fromMinorUnits,
  toCreateBody,
  toMinorUnits,
  toUpdateBody,
  type BudgetEntry,
  type EntryFormValues,
} from './entries';

const minorUnitsOf = (code: string) =>
  code === 'JPY' ? 0 : code === 'KWD' ? 3 : 2;
const schema = entryFormSchema(minorUnitsOf);
const valid: EntryFormValues = {
  dayId: 'd1',
  category: 'FOOD',
  amount: '25.50',
  currency: 'EGP',
  note: '',
};
const entry: BudgetEntry = {
  id: 'e1',
  itineraryId: 'i1',
  dayId: 'd1',
  category: 'FOOD',
  amountMinor: 2550,
  currency: 'EGP',
  note: 'Dinner',
  bookingId: null,
};

function amountError(values: Partial<EntryFormValues>) {
  const result = schema.safeParse({ ...valid, ...values });
  return result.success
    ? undefined
    : result.error.issues.find((i) => i.path[0] === 'amount')?.message;
}

describe('amount conversion (ITN-14)', () => {
  it.each([
    ['25.50', 2, 2550],
    ['25.5', 2, 2550],
    ['25', 2, 2500],
    ['25.', 2, 2500],
    [' 0 ', 2, 0],
    ['1234', 0, 1234],
    ['1.234', 3, 1234],
  ])('reads %p with %i decimals as %i minor units', (text, units, minor) => {
    expect(toMinorUnits(text, units)).toBe(minor);
  });

  it.each([['-1'], ['abc'], ['1,5'], ['.5'], [''], ['25.555'], ['1e3']])(
    'rejects %p',
    (text) => expect(toMinorUnits(text, 2)).toBeNull(),
  );

  it('rejects decimals for a currency without minor units', () => {
    expect(toMinorUnits('10.5', 0)).toBeNull();
  });

  it('shows stored amounts with the currency decimals', () => {
    expect(fromMinorUnits(2550, 2)).toBe('25.50');
    expect(fromMinorUnits(5, 2)).toBe('0.05');
    expect(fromMinorUnits(1234, 0)).toBe('1234');
    expect(fromMinorUnits(1234, 3)).toBe('1.234');
  });
});

describe('entryFormSchema', () => {
  it('accepts a valid entry', () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it('explains the decimals the chosen currency allows', () => {
    expect(amountError({ amount: '1.999' })).toBe(
      'Enter an amount of 0 or more with up to 2 decimals.',
    );
    expect(amountError({ amount: '10.5', currency: 'JPY' })).toBe(
      'Enter a whole amount of 0 or more.',
    );
    expect(amountError({ amount: '' })).toBe('Enter an amount.');
  });

  it('rejects an amount above the API limit', () => {
    expect(amountError({ amount: String(MAX_AMOUNT_MINOR / 100 + 1) })).toBe(
      'That amount is too large.',
    );
    expect(
      amountError({ amount: String(MAX_AMOUNT_MINOR / 100) }),
    ).toBeUndefined();
  });

  it('limits the note to the API maximum', () => {
    expect(
      schema.safeParse({ ...valid, note: 'x'.repeat(NOTE_MAX) }).success,
    ).toBe(true);
    expect(
      schema.safeParse({ ...valid, note: 'x'.repeat(NOTE_MAX + 1) }).success,
    ).toBe(false);
  });
});

describe('request bodies', () => {
  it('creates with minor units and leaves out an empty note', () => {
    expect(toCreateBody(valid, minorUnitsOf)).toEqual({
      category: 'FOOD',
      amountMinor: 2550,
      currency: 'EGP',
    });
    expect(
      toCreateBody({ ...valid, note: '  Lunch ' }, minorUnitsOf).note,
    ).toBe('Lunch');
  });

  it('updates only what changed, and nothing when nothing did', () => {
    const same = entryFormValues(
      entry,
      { dayId: '', currency: 'USD' },
      minorUnitsOf,
    );
    expect(same).toEqual({ ...valid, note: 'Dinner' });
    expect(toUpdateBody(same, entry, minorUnitsOf)).toBeNull();
    expect(
      toUpdateBody({ ...same, category: 'ACTIVITIES' }, entry, minorUnitsOf),
    ).toEqual({
      category: 'ACTIVITIES',
    });
    expect(toUpdateBody({ ...same, note: '' }, entry, minorUnitsOf)).toEqual({
      note: '',
    });
  });

  it('sends the amount with a new currency, since minor units depend on it', () => {
    expect(
      toUpdateBody(
        { ...entryFormValues(entry, valid, minorUnitsOf), currency: 'USD' },
        entry,
        minorUnitsOf,
      ),
    ).toEqual({ amountMinor: 2550, currency: 'USD' });
  });

  it('starts a new entry on the given day and currency', () => {
    expect(
      entryFormValues(
        undefined,
        { dayId: 'd2', currency: 'EUR' },
        minorUnitsOf,
      ),
    ).toEqual({
      dayId: 'd2',
      currency: 'EUR',
      category: 'FOOD',
      amount: '',
      note: '',
    });
  });
});

describe('dayOptions', () => {
  it('names each day by number, date and city', () => {
    expect(
      dayOptions([
        { id: 'd1', dayNumber: 1, date: '2026-12-08', cityName: 'Cairo' },
        { id: 'd2', dayNumber: 2, date: '2026-12-09', cityName: null },
      ]),
    ).toEqual([
      { id: 'd1', label: 'Day 1 · Tue, Dec 8, 2026 · Cairo' },
      { id: 'd2', label: 'Day 2 · Wed, Dec 9, 2026' },
    ]);
  });
});
