/** Create airline and hotel forms (FLT-01, HTL-01): limits mirror the API's CreateAirlineDto and CreateHotelDto. Pure. */
import { z } from 'zod';
import { ApiError, isApiError } from '@/shared/api/errors';
import type { Schemas } from '@/shared/api/types';
import type { AdminProvider } from './types';

export type CreateAirlineBody = Schemas['CreateAirlineDto'];
export type CreateHotelBody = Schemas['CreateHotelDto'];
export type CreatedAirline = Schemas['AirlineDto'];
export type CreatedHotel = Schemas['HotelDto'];

/** A new airline as the provider list and the moderator form's picker describe it. */
export function airlineToProvider(
  airline: Pick<CreatedAirline, 'id' | 'name' | 'code' | 'isActive'>,
): AdminProvider {
  return {
    id: airline.id,
    type: 'AIRLINE',
    name: airline.name,
    code: airline.code,
    cityId: null,
    isActive: airline.isActive,
  };
}

/** A new hotel as the provider list and the moderator form's picker describe it. */
export function hotelToProvider(
  hotel: Pick<CreatedHotel, 'id' | 'name' | 'cityId' | 'isActive'>,
): AdminProvider {
  return {
    id: hotel.id,
    type: 'HOTEL',
    name: hotel.name,
    code: null,
    cityId: hotel.cityId,
    isActive: hotel.isActive,
  };
}

export const NAME_MIN = 2;
export const NAME_MAX = 100;
export const CODE_MAX = 3;
export const ADDRESS_MIN = 5;
export const ADDRESS_MAX = 200;
export const DESCRIPTION_MAX = 2000;
export const AMENITIES_MAX = 30;
export const AMENITY_MAX = 50;
export const STAR_CLASSES = ['1', '2', '3', '4', '5'] as const;

/**
 * A country with its cities, as the destination loader returns them. Declared here rather than
 * imported from the hotels feature, which exposes it only through its server-only entry.
 */
export type CountryOption = {
  code: string;
  name: string;
  cities: { cityId: string; name: string }[];
};

/** Splits the amenities text on commas and new lines, trims, drops empties and repeats (ignoring case). */
export function parseAmenities(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const item = raw.trim();
    const key = item.toLowerCase();
    if (item === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

const nameSchema = z
  .string()
  .trim()
  .min(NAME_MIN, `Enter a name of at least ${NAME_MIN} characters.`)
  .max(NAME_MAX, `Use at most ${NAME_MAX} characters.`);

export const airlineSchema = z.object({
  name: nameSchema,
  code: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9]{2,3}$/,
      'Use 2 or 3 letters or digits, for example MS.',
    ),
});
export type AirlineValues = z.infer<typeof airlineSchema>;
export const AIRLINE_FIELDS = ['name', 'code'] as const;

export const hotelSchema = z.object({
  name: nameSchema,
  address: z
    .string()
    .trim()
    .min(ADDRESS_MIN, `Enter an address of at least ${ADDRESS_MIN} characters.`)
    .max(ADDRESS_MAX, `Use at most ${ADDRESS_MAX} characters.`),
  /** Only narrows the city list; the API takes the country from the city. */
  countryCode: z.string().min(1, 'Choose the country.'),
  cityId: z.string().min(1, 'Choose the city.'),
  description: z
    .string()
    .trim()
    .max(DESCRIPTION_MAX, `Use at most ${DESCRIPTION_MAX} characters.`),
  starClass: z.union([z.enum(STAR_CLASSES), z.literal('')]),
  amenities: z.string().superRefine((text, ctx) => {
    const items = parseAmenities(text);
    if (items.length > AMENITIES_MAX)
      ctx.addIssue({
        code: 'custom',
        message: `Add at most ${AMENITIES_MAX} amenities.`,
      });
    else if (items.some((item) => item.length > AMENITY_MAX))
      ctx.addIssue({
        code: 'custom',
        message: `Keep each amenity to ${AMENITY_MAX} characters or fewer.`,
      });
  }),
});
export type HotelValues = z.infer<typeof hotelSchema>;
export const HOTEL_FIELDS = [
  'name',
  'address',
  'countryCode',
  'cityId',
  'description',
  'starClass',
  'amenities',
] as const;

/** The request body: the code in capitals, as the API stores it. */
export function toAirlineBody(values: AirlineValues): CreateAirlineBody {
  return { name: values.name.trim(), code: values.code.trim().toUpperCase() };
}

/** The request body: optional fields are left out when empty, so the API's defaults apply. */
export function toHotelBody(values: HotelValues): CreateHotelBody {
  const description = values.description.trim();
  const amenities = parseAmenities(values.amenities);
  return {
    name: values.name.trim(),
    address: values.address.trim(),
    cityId: values.cityId,
    ...(description ? { description } : {}),
    ...(values.starClass ? { starClass: Number(values.starClass) } : {}),
    ...(amenities.length > 0 ? { amenities } : {}),
  };
}

export const DUPLICATE_CODE_MESSAGE = 'Another airline already uses this code.';

/**
 * The API answers a taken airline code with 409 DUPLICATE_KEY and the field error "code already
 * exists". The same error is returned with that wording replaced, so it reads well under the input.
 */
export function withDuplicateCodeMessage(error: unknown): unknown {
  if (!isApiError(error) || error.code !== 'DUPLICATE_KEY') return error;
  return new ApiError({
    status: error.status,
    code: error.code,
    message: error.message,
    fieldErrors: { ...error.fieldErrors, code: DUPLICATE_CODE_MESSAGE },
  });
}

/**
 * The first message of a react-hook-form error, also when the API put it on an item of a list
 * (`amenities[2]` becomes `amenities.2`), so the list input can still show it.
 */
export function firstMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { message } = error as { message?: unknown };
  if (typeof message === 'string') return message;
  for (const child of Object.values(error)) {
    const found = firstMessage(child);
    if (found) return found;
  }
  return undefined;
}
