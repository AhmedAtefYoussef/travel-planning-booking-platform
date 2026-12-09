import { describe, expect, it } from 'vitest';
import {
  EMPTY_ITINERARY_FORM,
  formValuesOf,
  isCalendarDate,
  itineraryFormSchema,
  otherVisibility,
  toCreateBody,
  toUpdateBody,
  type ItineraryFormValues,
  type UpdateItineraryBody,
} from './itinerary-form';

const valid: ItineraryFormValues = {
  title: 'Spring in Japan',
  countries: ['JP', 'KR'],
  startDate: '2027-03-01',
  visibility: 'PRIVATE',
};

describe('isCalendarDate', () => {
  it.each(['2027-03-01', '2028-02-29', '2027-12-31'])('accepts %s', (v) => {
    expect(isCalendarDate(v)).toBe(true);
  });

  it.each([
    '2027-02-29',
    '2027-02-30',
    '2027-13-01',
    '2027-3-1',
    '',
    '2027-03-01T00:00',
  ])('rejects %j', (v) => {
    expect(isCalendarDate(v)).toBe(false);
  });
});

describe('itineraryFormSchema', () => {
  it('accepts a valid object', () => {
    expect(itineraryFormSchema.safeParse(valid).success).toBe(true);
  });

  it('trims the title', () => {
    const r = itineraryFormSchema.safeParse({ ...valid, title: '  Trip  ' });
    expect(r.success && r.data.title).toBe('Trip');
  });

  it.each(['', '   '])('rejects empty title %j', (title) => {
    const r = itineraryFormSchema.safeParse({ ...valid, title });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['title']);
  });

  it('accepts a 100-char title and rejects 101', () => {
    expect(
      itineraryFormSchema.safeParse({ ...valid, title: 'a'.repeat(100) })
        .success,
    ).toBe(true);
    const r = itineraryFormSchema.safeParse({
      ...valid,
      title: 'a'.repeat(101),
    });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['title']);
  });

  it('rejects empty countries', () => {
    const r = itineraryFormSchema.safeParse({ ...valid, countries: [] });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['countries']);
  });

  it('rejects duplicate countries', () => {
    const r = itineraryFormSchema.safeParse({
      ...valid,
      countries: ['JP', 'JP'],
    });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['countries']);
  });

  it('rejects an invalid start date', () => {
    const r = itineraryFormSchema.safeParse({
      ...valid,
      startDate: '2027-02-30',
    });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['startDate']);
  });

  it('rejects an unknown visibility', () => {
    const r = itineraryFormSchema.safeParse({ ...valid, visibility: 'SECRET' });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['visibility']);
  });
});

describe('toCreateBody', () => {
  it('trims the title and keeps visibility', () => {
    const body = toCreateBody({
      ...valid,
      title: '  Trip ',
      visibility: 'PUBLIC',
    });
    expect(body).toEqual({
      title: 'Trip',
      countries: ['JP', 'KR'],
      startDate: '2027-03-01',
      visibility: 'PUBLIC',
    });
  });

  it('copies countries instead of sharing the array', () => {
    const body = toCreateBody(valid);
    expect(body.countries).toEqual(valid.countries);
    expect(body.countries).not.toBe(valid.countries);
  });
});

describe('toUpdateBody', () => {
  it('returns null when nothing changed', () => {
    expect(toUpdateBody({ ...valid }, valid)).toBeNull();
  });

  it('ignores surrounding whitespace in the title', () => {
    expect(
      toUpdateBody({ ...valid, title: `  ${valid.title}  ` }, valid),
    ).toBeNull();
  });

  it('ignores country order', () => {
    expect(
      toUpdateBody({ ...valid, countries: ['KR', 'JP'] }, valid),
    ).toBeNull();
  });

  it.each<[string, Partial<ItineraryFormValues>, UpdateItineraryBody]>([
    ['title', { title: ' New ' }, { title: 'New' }],
    ['countries', { countries: ['JP'] }, { countries: ['JP'] }],
    ['startDate', { startDate: '2027-04-01' }, { startDate: '2027-04-01' }],
    ['visibility', { visibility: 'PUBLIC' }, { visibility: 'PUBLIC' }],
  ])('returns only %s when it alone changed', (_f, change, expected) => {
    expect(toUpdateBody({ ...valid, ...change }, valid)).toEqual(expected);
  });

  it('returns several fields when several changed', () => {
    expect(
      toUpdateBody(
        {
          ...valid,
          title: 'New',
          countries: ['JP', 'KR', 'CN'],
          visibility: 'PUBLIC',
        },
        valid,
      ),
    ).toEqual({
      title: 'New',
      countries: ['JP', 'KR', 'CN'],
      visibility: 'PUBLIC',
    });
  });
});

describe('form helpers', () => {
  it('defaults new itineraries to PRIVATE', () => {
    expect(EMPTY_ITINERARY_FORM.visibility).toBe('PRIVATE');
  });

  it('formValuesOf copies an itinerary into form values', () => {
    const countries = ['JP'];
    const values = formValuesOf({ ...valid, countries });
    expect(values).toEqual({ ...valid, countries: ['JP'] });
    expect(values.countries).not.toBe(countries);
  });

  it('otherVisibility toggles both ways', () => {
    expect(otherVisibility('PUBLIC')).toBe('PRIVATE');
    expect(otherVisibility('PRIVATE')).toBe('PUBLIC');
  });
});
