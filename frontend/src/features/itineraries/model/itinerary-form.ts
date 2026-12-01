import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';
import type { Itinerary } from './days';

export type CreateItineraryBody = Schemas['CreateItineraryDto'];
export type UpdateItineraryBody = Schemas['UpdateItineraryDto'];
export type Visibility = Itinerary['visibility'];

/** ITN-01: the title limit the API enforces. */
export const TITLE_MAX = 100;

/** True for a real calendar date written as YYYY-MM-DD (rejects 2027-02-30). */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

/**
 * ITN-01 / ITN-20 form rules. They mirror the API so mistakes show next to the field before a
 * round trip (GEN-02); the API still validates everything (GEN-13), and its fieldErrors are shown
 * the same way.
 */
export const itineraryFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title.')
    .max(TITLE_MAX, `Use at most ${TITLE_MAX} characters.`),
  countries: z
    .array(z.string())
    .min(1, 'Choose at least one country.')
    .refine((c) => new Set(c).size === c.length, 'Each country only once.'),
  startDate: z.string().refine(isCalendarDate, 'Enter a valid start date.'),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
});

export type ItineraryFormValues = z.infer<typeof itineraryFormSchema>;

/** Field names the form shows, for mapping the API's fieldErrors (GEN-02). */
export const ITINERARY_FORM_FIELDS = [
  'title',
  'countries',
  'startDate',
  'visibility',
] as const satisfies readonly (keyof ItineraryFormValues)[];

/** A new itinerary is Private unless the traveller says otherwise (ITN-01). */
export const EMPTY_ITINERARY_FORM: ItineraryFormValues = {
  title: '',
  countries: [],
  startDate: '',
  visibility: 'PRIVATE',
};

/** The form prefilled from an existing itinerary (edit mode). */
export function formValuesOf(
  itinerary: Pick<
    Itinerary,
    'title' | 'countries' | 'startDate' | 'visibility'
  >,
): ItineraryFormValues {
  return {
    title: itinerary.title,
    countries: [...itinerary.countries],
    startDate: itinerary.startDate,
    visibility: itinerary.visibility,
  };
}

/** POST /api/itineraries body from valid form values. */
export function toCreateBody(values: ItineraryFormValues): CreateItineraryBody {
  return {
    title: values.title.trim(),
    countries: [...values.countries],
    startDate: values.startDate,
    visibility: values.visibility,
  };
}

function sameCountries(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((c) => set.has(c));
}

/**
 * PATCH /api/itineraries/:id body with only the fields that changed; `null` when nothing changed
 * (the API answers an empty PATCH with 400, so the caller skips the request).
 */
export function toUpdateBody(
  values: ItineraryFormValues,
  original: ItineraryFormValues,
): UpdateItineraryBody | null {
  const body: UpdateItineraryBody = {};
  const title = values.title.trim();
  if (title !== original.title) body.title = title;
  if (!sameCountries(values.countries, original.countries))
    body.countries = [...values.countries];
  if (values.startDate !== original.startDate)
    body.startDate = values.startDate;
  if (values.visibility !== original.visibility)
    body.visibility = values.visibility;
  return Object.keys(body).length > 0 ? body : null;
}

/** The other visibility, for the Public/Private toggle (ITN-20). */
export function otherVisibility(v: Visibility): Visibility {
  return v === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC';
}
