import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';
import type { CityGroup, Itinerary, ItineraryDay } from './days';

export type AddDayBody = Schemas['AddDayDto'];
export type UpdateDayBody = Schemas['UpdateDayDto'];
export type MoveDayBody = Schemas['MoveDayDto'];
export type City = Schemas['CityDto'];

/** ITN-05: an itinerary has at most 60 days (the API answers the 61st with ITINERARY_DAY_LIMIT). */
export const MAX_DAYS = 60;
/** ITN-05: the notes limit the API enforces. */
export const NOTES_MAX = 2000;

/** ITN-05 / ITN-09: every day needs a city from the predefined list; notes are optional. */
export const dayFormSchema = z.object({
  cityId: z.string().min(1, 'Choose a city.'),
  notes: z.string().max(NOTES_MAX, `Use at most ${NOTES_MAX} characters.`),
});

export type DayFormValues = z.infer<typeof dayFormSchema>;
export const DAY_FORM_FIELDS = ['cityId', 'notes'] as const;

export const EMPTY_DAY_FORM: DayFormValues = { cityId: '', notes: '' };

/** POST .../days body: notes are only sent when there are some. */
export function toAddDayBody(values: DayFormValues): AddDayBody {
  const notes = values.notes.trim();
  return notes ? { cityId: values.cityId, notes } : { cityId: values.cityId };
}

/**
 * PATCH .../days/:dayId body with only what changed; `null` when nothing did (the API answers an
 * empty PATCH with 400). Clearing the notes sends `notes: ""`.
 */
export function toUpdateDayBody(
  values: DayFormValues,
  day: Pick<ItineraryDay, 'cityId' | 'notes'>,
): UpdateDayBody | null {
  const body: UpdateDayBody = {};
  if (values.cityId !== day.cityId) body.cityId = values.cityId;
  const notes = values.notes.trim();
  if (notes !== day.notes) body.notes = notes;
  return Object.keys(body).length > 0 ? body : null;
}

/**
 * ITN-08: the API move for a drag from `activeId` onto `overId` in the current day order: the
 * 1-based position the dragged day takes. `null` when nothing moves (dropped on itself or outside).
 */
export function moveForDrop(
  orderedIds: readonly string[],
  activeId: string,
  overId: string | null,
): MoveDayBody | null {
  if (!overId || activeId === overId) return null;
  const from = orderedIds.indexOf(activeId);
  const to = orderedIds.indexOf(overId);
  if (from < 0 || to < 0) return null;
  return { dayId: activeId, position: to + 1 };
}

/** ITN-08: the move for the Move up (-1) / Move down (+1) buttons; `null` at either end. */
export function moveByStep(
  orderedIds: readonly string[],
  dayId: string,
  step: -1 | 1,
): MoveDayBody | null {
  const from = orderedIds.indexOf(dayId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= orderedIds.length) return null;
  return { dayId, position: to + 1 };
}

/**
 * The day order right after a move, shown while the API saves it (optimistic). Numbers and dates
 * are left as they were: the API's response replaces them a moment later.
 */
export function applyMove<T extends { id: string }>(
  days: readonly T[],
  move: MoveDayBody,
): T[] {
  const from = days.findIndex((d) => d.id === move.dayId);
  if (from < 0) return [...days];
  const next = [...days];
  const [moved] = next.splice(from, 1);
  next.splice(Math.min(Math.max(move.position - 1, 0), next.length), 0, moved);
  return next;
}

/** Cities grouped by country for the city picker, each list sorted by name. */
export function citiesByCountry(
  cities: readonly City[],
  countryCodes: readonly string[],
): { countryCode: string; cities: City[] }[] {
  return countryCodes
    .map((code) => ({
      countryCode: code,
      cities: cities
        .filter((c) => c.countryCode === code)
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((g) => g.cities.length > 0);
}

/** `YYYY-MM-DD` plus `days` calendar days (UTC, so no time-zone shift). */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * ITN-08: what the itinerary looks like right after a move, while the API saves it. Days are
 * renumbered 1..n, dates follow the start date and consecutive same-city days are regrouped, the
 * same rules the API applies. Subtotals are left empty (`pending`) because only the API adds up
 * costs; its response replaces this whole object a moment later (GEN-13).
 */
export function optimisticMove(
  itinerary: Itinerary,
  move: MoveDayBody,
): Itinerary {
  const ordered = [...itinerary.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const days = applyMove(ordered, move).map((day, i) => ({
    ...day,
    dayNumber: i + 1,
    date: addDays(itinerary.startDate, i),
  }));
  const cityGroups: CityGroup[] = [];
  for (const day of days) {
    const last = cityGroups.at(-1);
    if (last && last.cityId === day.cityId) {
      last.toDay = day.dayNumber;
      last.endDate = day.date;
      last.dayCount += 1;
    } else {
      cityGroups.push({
        cityId: day.cityId,
        cityName: day.cityName,
        fromDay: day.dayNumber,
        toDay: day.dayNumber,
        startDate: day.date,
        endDate: day.date,
        dayCount: 1,
        subtotals: [],
      });
    }
  }
  return { ...itinerary, days, cityGroups };
}
