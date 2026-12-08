import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_DESCRIPTION_MAX,
  ACTIVITY_NAME_MAX,
  activityFormSchema,
  activityFormValuesOf,
  costEditable,
  digitsLookup,
  emptyActivityForm,
  fromMinor,
  toCreateActivityBody,
  toFormField,
  toMinor,
  toUpdateActivityBody,
  type ActivityFormValues,
} from './activity-form';
import type { Activity } from './days';

const digitsOf = digitsLookup([
  { code: 'JPY', name: 'Japanese yen', minorUnits: 0 },
  { code: 'EGP', name: 'Egyptian pound', minorUnits: 2 },
  { code: 'USD', name: 'US dollar', minorUnits: 2 },
  { code: 'KWD', name: 'Kuwaiti dinar', minorUnits: 3 },
]);
/** The currency list failed to load: no currency is known. */
const noCurrencies = digitsLookup([]);

const form = (over: Partial<ActivityFormValues> = {}): ActivityFormValues => ({
  name: 'Pyramids',
  description: 'Visit',
  time: '',
  amount: '',
  currency: '',
  ...over,
});

const activity = (over: Partial<Activity> = {}): Activity => ({
  id: 'a1',
  dayId: 'd1',
  name: 'Pyramids',
  description: 'Visit',
  time: '09:00',
  costMinor: 1250,
  currency: 'EGP',
  images: [],
  ...over,
});

const bare = (): Activity =>
  activity({ time: null, costMinor: null, currency: null });

const unchangedForm = (over: Partial<ActivityFormValues> = {}) =>
  form({ time: '09:00', amount: '12.50', currency: 'EGP', ...over });

describe('toMinor', () => {
  it.each<[string, number, number]>([
    ['12.5', 2, 1250],
    ['12.50', 2, 1250],
    ['0', 2, 0],
    ['500', 0, 500],
    ['1.234', 3, 1234],
    ['  7.5  ', 2, 750],
  ])('converts %j with %i decimals to %i', (amount, digits, expected) => {
    expect(toMinor(amount, digits)).toBe(expected);
  });

  it.each<[string, number]>([
    ['12.345', 2],
    ['1.5', 0],
    ['-1', 2],
    ['1e3', 2],
    ['', 2],
    [' ', 2],
    ['12.', 2],
    ['.5', 2],
    ['abc', 2],
    ['99999999999999999999', 2],
  ])('rejects %j with %i decimals', (amount, digits) => {
    expect(toMinor(amount, digits)).toBeNull();
  });
});

describe('fromMinor', () => {
  it.each<[number, number, string]>([
    [1250, 2, '12.50'],
    [5, 2, '0.05'],
    [0, 2, '0.00'],
    [500, 0, '500'],
    [1234, 3, '1.234'],
  ])('formats %i with %i decimals as %j', (minor, digits, expected) => {
    expect(fromMinor(minor, digits)).toBe(expected);
  });

  it.each<[number, number]>([
    [1250, 2],
    [5, 2],
    [0, 3],
    [500, 0],
    [1234, 3],
  ])('round-trips %i with %i decimals', (minor, digits) => {
    expect(toMinor(fromMinor(minor, digits), digits)).toBe(minor);
  });
});

describe('activityFormSchema', () => {
  const schema = activityFormSchema(digitsOf);
  const pathOf = (values: ActivityFormValues) => {
    const r = schema.safeParse(values);
    return r.success ? null : r.error.issues.map((i) => i.path.join('.'));
  };

  it('accepts a minimal valid form', () => {
    expect(schema.safeParse(form()).success).toBe(true);
  });

  it.each<['name' | 'description', string]>([
    ['name', ''],
    ['name', '   '],
    ['description', ''],
    ['description', '   '],
  ])('requires a trimmed %s (%j)', (field, value) => {
    expect(pathOf(form({ [field]: value }))).toEqual([field]);
  });

  it('enforces the name length limit', () => {
    expect(
      schema.safeParse(form({ name: 'a'.repeat(ACTIVITY_NAME_MAX) })).success,
    ).toBe(true);
    expect(pathOf(form({ name: 'a'.repeat(ACTIVITY_NAME_MAX + 1) }))).toEqual([
      'name',
    ]);
  });

  it('enforces the description length limit', () => {
    expect(
      schema.safeParse(
        form({ description: 'a'.repeat(ACTIVITY_DESCRIPTION_MAX) }),
      ).success,
    ).toBe(true);
    expect(
      pathOf(form({ description: 'a'.repeat(ACTIVITY_DESCRIPTION_MAX + 1) })),
    ).toEqual(['description']);
  });

  it.each<[string, boolean]>([
    ['', true],
    ['09:30', true],
    ['24:00', false],
    ['9:30', false],
  ])('time %j valid=%s', (time, valid) => {
    const r = schema.safeParse(form({ time }));
    expect(r.success).toBe(valid);
    if (!r.success) expect(r.error.issues[0].path).toEqual(['time']);
  });

  it('accepts an empty amount without a currency', () => {
    expect(schema.safeParse(form({ amount: '', currency: '' })).success).toBe(
      true,
    );
  });

  it('requires a currency when there is an amount', () => {
    expect(pathOf(form({ amount: '5', currency: '' }))).toEqual(['currency']);
  });

  it('flags an amount invalid for the currency', () => {
    const r = schema.safeParse(form({ amount: '1.5', currency: 'JPY' }));
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0].path).toEqual(['amount']);
      expect(r.error.issues[0].message).toMatch(/whole amount/);
    }
  });
});

describe('toCreateActivityBody', () => {
  it('omits time and cost when empty', () => {
    expect(toCreateActivityBody(form(), digitsOf)).toEqual({
      name: 'Pyramids',
      description: 'Visit',
    });
  });

  it('includes the time', () => {
    expect(toCreateActivityBody(form({ time: '10:15' }), digitsOf)).toEqual({
      name: 'Pyramids',
      description: 'Visit',
      time: '10:15',
    });
  });

  it.each<[string, string, number]>([
    ['12.5', 'EGP', 1250],
    ['500', 'JPY', 500],
    ['1.234', 'KWD', 1234],
  ])('converts amount %j in %s to %i', (amount, currency, costMinor) => {
    expect(toCreateActivityBody(form({ amount, currency }), digitsOf)).toEqual({
      name: 'Pyramids',
      description: 'Visit',
      costMinor,
      currency,
    });
  });

  it('trims name and description', () => {
    expect(
      toCreateActivityBody(
        form({ name: '  A  ', description: ' B ' }),
        digitsOf,
      ),
    ).toEqual({ name: 'A', description: 'B' });
  });
});

describe('toUpdateActivityBody', () => {
  it('is null when nothing changed', () => {
    expect(toUpdateActivityBody(unchangedForm(), activity(), digitsOf)).toBe(
      null,
    );
  });

  it('treats an equivalent amount and padded name as unchanged', () => {
    expect(
      toUpdateActivityBody(
        unchangedForm({ amount: '12.5', name: '  Pyramids  ' }),
        activity(),
        digitsOf,
      ),
    ).toBe(null);
  });

  it('sends removeTime when the time is cleared', () => {
    const body = toUpdateActivityBody(
      unchangedForm({ time: '' }),
      activity(),
      digitsOf,
    );
    expect(body).toEqual({ removeTime: true });
    expect(body).not.toHaveProperty('time');
  });

  it('sends only the new time', () => {
    expect(
      toUpdateActivityBody(
        unchangedForm({ time: '11:00' }),
        activity(),
        digitsOf,
      ),
    ).toEqual({ time: '11:00' });
  });

  it('sends removeCost when the amount is cleared', () => {
    const body = toUpdateActivityBody(
      unchangedForm({ amount: '' }),
      activity(),
      digitsOf,
    );
    expect(body).toEqual({ removeCost: true });
    expect(body).not.toHaveProperty('costMinor');
    expect(body).not.toHaveProperty('currency');
  });

  it('sends the new cost when the amount changes', () => {
    expect(
      toUpdateActivityBody(
        unchangedForm({ amount: '20' }),
        activity(),
        digitsOf,
      ),
    ).toEqual({ costMinor: 2000, currency: 'EGP' });
  });

  it('sends the new cost when only the currency changes', () => {
    expect(
      toUpdateActivityBody(
        unchangedForm({ currency: 'KWD' }),
        activity(),
        digitsOf,
      ),
    ).toEqual({ costMinor: 12500, currency: 'KWD' });
  });

  it('sends only the changed name', () => {
    expect(
      toUpdateActivityBody(
        unchangedForm({ name: 'Sphinx' }),
        activity(),
        digitsOf,
      ),
    ).toEqual({ name: 'Sphinx' });
  });

  it('adds a time to an activity without one', () => {
    expect(
      toUpdateActivityBody(form({ time: '08:00' }), bare(), digitsOf),
    ).toEqual({ time: '08:00' });
  });

  it('adds a cost to an activity without one', () => {
    expect(
      toUpdateActivityBody(
        form({ amount: '3', currency: 'EGP' }),
        bare(),
        digitsOf,
      ),
    ).toEqual({ costMinor: 300, currency: 'EGP' });
  });

  it('is null when time and cost stay empty', () => {
    expect(toUpdateActivityBody(form(), bare(), digitsOf)).toBe(null);
  });
});

describe('activityFormValuesOf', () => {
  it('prefills the amount and currency from the cost', () => {
    expect(activityFormValuesOf(activity(), digitsOf, 'USD')).toEqual({
      name: 'Pyramids',
      description: 'Visit',
      time: '09:00',
      amount: '12.50',
      currency: 'EGP',
    });
  });

  it('uses the fallback currency and an empty amount without a cost', () => {
    const values = activityFormValuesOf(bare(), digitsOf, 'USD');
    expect(values.amount).toBe('');
    expect(values.currency).toBe('USD');
  });

  it('maps a null time to an empty string', () => {
    expect(activityFormValuesOf(bare(), digitsOf).time).toBe('');
  });
});

describe('form helpers', () => {
  it('maps costMinor to the amount field', () => {
    expect(toFormField('costMinor')).toBe('amount');
  });

  it.each<[string]>([['name'], ['time'], ['currency']])(
    'leaves %s unchanged',
    (field) => {
      expect(toFormField(field)).toBe(field);
    },
  );

  it('starts an empty form with the given currency', () => {
    expect(emptyActivityForm('EGP').currency).toBe('EGP');
  });
});

describe('unknown currencies (ITN-10)', () => {
  it('refuses a currency the list does not have instead of assuming 2 decimals', () => {
    const r = activityFormSchema(noCurrencies).safeParse(
      form({ amount: '1500', currency: 'JPY' }),
    );
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
      ['currency', 'Choose a currency from the list.'],
    ]);
  });

  it('sends JPY in whole units: 1500 yen is costMinor 1500, never 150000', () => {
    expect(
      toCreateActivityBody(form({ amount: '1500', currency: 'JPY' }), digitsOf),
    ).toMatchObject({ costMinor: 1500, currency: 'JPY' });
    expect(
      toCreateActivityBody(
        form({ amount: '1500', currency: 'JPY' }),
        noCurrencies,
      ),
    ).not.toHaveProperty('costMinor');
  });

  it('locks a saved cost whose currency is unknown and never removes it on save', () => {
    const saved = activity({ costMinor: 1500, currency: 'JPY' });
    expect(costEditable(saved, digitsOf)).toBe(true);
    expect(costEditable(saved, noCurrencies)).toBe(false);
    expect(
      costEditable(activity({ costMinor: null, currency: null }), noCurrencies),
    ).toBe(true);

    const values = activityFormValuesOf(saved, noCurrencies);
    expect(values.amount).toBe('');
    expect(
      toUpdateActivityBody(
        { ...values, name: 'Temple' },
        saved,
        noCurrencies,
        true,
      ),
    ).toEqual({ name: 'Temple' });
  });
});
