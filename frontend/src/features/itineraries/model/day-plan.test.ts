import { describe, expect, it } from 'vitest';
import {
  MAX_DAYS,
  NOTES_MAX,
  applyMove,
  citiesByCountry,
  dayFormSchema,
  moveByStep,
  moveForDrop,
  toAddDayBody,
  toUpdateDayBody,
  type City,
  type DayFormValues,
  type MoveDayBody,
} from './day-plan';

const ids = ['a', 'b', 'c', 'd'];
const days = ids.map((id) => ({ id }));
const orderOf = (list: { id: string }[]) => list.map((d) => d.id);

describe('constants', () => {
  it('limits an itinerary to 60 days', () => {
    expect(MAX_DAYS).toBe(60);
  });
});

describe('dayFormSchema', () => {
  it('requires a city', () => {
    const r = dayFormSchema.safeParse({ cityId: '', notes: '' });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].message).toBe('Choose a city.');
    expect(!r.success && r.error.issues[0].path).toEqual(['cityId']);
  });

  it('accepts empty notes', () => {
    expect(
      dayFormSchema.safeParse({ cityId: 'cairo', notes: '' }).success,
    ).toBe(true);
  });

  it('accepts exactly NOTES_MAX characters', () => {
    const notes = 'a'.repeat(NOTES_MAX);
    expect(dayFormSchema.safeParse({ cityId: 'cairo', notes }).success).toBe(
      true,
    );
  });

  it('rejects NOTES_MAX + 1 characters', () => {
    const notes = 'a'.repeat(NOTES_MAX + 1);
    const r = dayFormSchema.safeParse({ cityId: 'cairo', notes });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['notes']);
  });
});

describe('toAddDayBody', () => {
  it.each<[string, string]>([
    ['empty', ''],
    ['whitespace', '  \n '],
  ])('omits %s notes', (_label, notes) => {
    expect(toAddDayBody({ cityId: 'cairo', notes })).toEqual({
      cityId: 'cairo',
    });
  });

  it('trims notes when present', () => {
    expect(toAddDayBody({ cityId: 'cairo', notes: '  Pyramids ' })).toEqual({
      cityId: 'cairo',
      notes: 'Pyramids',
    });
  });
});

describe('toUpdateDayBody', () => {
  const day = { cityId: 'cairo', notes: 'Pyramids' };

  it('returns null when nothing changed', () => {
    expect(toUpdateDayBody({ ...day }, day)).toBeNull();
  });

  it('ignores whitespace around unchanged notes', () => {
    expect(
      toUpdateDayBody({ cityId: 'cairo', notes: '  Pyramids  ' }, day),
    ).toBeNull();
  });

  it.each<[string, DayFormValues, ReturnType<typeof toUpdateDayBody>]>([
    ['city only', { cityId: 'luxor', notes: 'Pyramids' }, { cityId: 'luxor' }],
    ['notes only', { cityId: 'cairo', notes: ' Museum ' }, { notes: 'Museum' }],
    ['clearing notes', { cityId: 'cairo', notes: '  ' }, { notes: '' }],
    [
      'both',
      { cityId: 'luxor', notes: 'Temples' },
      { cityId: 'luxor', notes: 'Temples' },
    ],
  ])('returns %s', (_label, values, expected) => {
    expect(toUpdateDayBody(values, day)).toEqual(expected);
  });
});

describe('moveForDrop', () => {
  it('returns null when dropped on itself', () => {
    expect(moveForDrop(ids, 'b', 'b')).toBeNull();
  });

  it('returns null when dropped outside', () => {
    expect(moveForDrop(ids, 'b', null)).toBeNull();
  });

  it.each<[string, string, string]>([
    ['unknown active', 'x', 'a'],
    ['unknown over', 'a', 'x'],
  ])('returns null for %s', (_label, active, over) => {
    expect(moveForDrop(ids, active, over)).toBeNull();
  });

  it('moves a onto c to position 3', () => {
    expect(moveForDrop(ids, 'a', 'c')).toEqual({ dayId: 'a', position: 3 });
  });

  it('moves d onto a to position 1', () => {
    expect(moveForDrop(ids, 'd', 'a')).toEqual({ dayId: 'd', position: 1 });
  });
});

describe('moveByStep', () => {
  it('returns null moving the first day up', () => {
    expect(moveByStep(ids, 'a', -1)).toBeNull();
  });

  it('returns null moving the last day down', () => {
    expect(moveByStep(ids, 'd', 1)).toBeNull();
  });

  it('moves b up to position 1', () => {
    expect(moveByStep(ids, 'b', -1)).toEqual({ dayId: 'b', position: 1 });
  });

  it('moves b down to position 3', () => {
    expect(moveByStep(ids, 'b', 1)).toEqual({ dayId: 'b', position: 3 });
  });

  it('returns null for an unknown day', () => {
    expect(moveByStep(ids, 'x', 1)).toBeNull();
    expect(moveByStep(ids, 'x', -1)).toBeNull();
  });
});

describe('applyMove', () => {
  it('moves an item down', () => {
    expect(orderOf(applyMove(days, { dayId: 'a', position: 3 }))).toEqual([
      'b',
      'c',
      'a',
      'd',
    ]);
  });

  it('moves an item up', () => {
    expect(orderOf(applyMove(days, { dayId: 'd', position: 2 }))).toEqual([
      'a',
      'd',
      'b',
      'c',
    ]);
  });

  it('clamps a position past the end to the last slot', () => {
    expect(orderOf(applyMove(days, { dayId: 'a', position: 99 }))).toEqual([
      'b',
      'c',
      'd',
      'a',
    ]);
  });

  it('returns an equal but new array for an unknown day', () => {
    const result = applyMove(days, { dayId: 'x', position: 2 });
    expect(result).toEqual(days);
    expect(result).not.toBe(days);
  });

  it('does not mutate its input', () => {
    const input = ids.map((id) => ({ id }));
    const snapshot = structuredClone(input);
    applyMove(input, { dayId: 'a', position: 4 });
    expect(input).toEqual(snapshot);
  });
});

describe('applyMove with moveForDrop', () => {
  const pairs = ids.flatMap((_a, from) =>
    ids.flatMap((_b, to) =>
      from === to ? [] : [[from, to] as [number, number]],
    ),
  );

  it.each<[number, number]>(pairs)(
    'dragging index %i onto index %i lands it at the target index',
    (from, to) => {
      const move = moveForDrop(ids, ids[from], ids[to]) as MoveDayBody;
      expect(move).not.toBeNull();
      expect(orderOf(applyMove(days, move)).indexOf(ids[from])).toBe(to);
    },
  );
});

describe('citiesByCountry', () => {
  const city = (cityId: string, name: string, countryCode: string): City => ({
    cityId,
    name,
    countryCode,
  });
  const cities = [
    city('osaka', 'Osaka', 'JP'),
    city('seoul', 'Seoul', 'KR'),
    city('kyoto', 'Kyoto', 'JP'),
    city('busan', 'Busan', 'KR'),
    city('cairo', 'Cairo', 'EG'),
  ];

  it('groups in the given country order and sorts by name', () => {
    const groups = citiesByCountry(cities, ['KR', 'JP']);
    expect(groups.map((g) => g.countryCode)).toEqual(['KR', 'JP']);
    expect(groups[0].cities.map((c) => c.name)).toEqual(['Busan', 'Seoul']);
    expect(groups[1].cities.map((c) => c.name)).toEqual(['Kyoto', 'Osaka']);
  });

  it('drops countries with no cities', () => {
    const groups = citiesByCountry(cities, ['JP', 'FR']);
    expect(groups.map((g) => g.countryCode)).toEqual(['JP']);
  });

  it('ignores cities of other countries', () => {
    const groups = citiesByCountry(cities, ['EG']);
    expect(groups).toEqual([
      { countryCode: 'EG', cities: [city('cairo', 'Cairo', 'EG')] },
    ]);
  });
});
