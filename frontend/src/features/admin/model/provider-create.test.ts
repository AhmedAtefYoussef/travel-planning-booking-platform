import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  withDuplicateCodeMessage,
  DUPLICATE_CODE_MESSAGE,
  airlineSchema,
  airlineToProvider,
  firstMessage,
  hotelSchema,
  hotelToProvider,
  parseAmenities,
  toAirlineBody,
  toHotelBody,
  type HotelValues,
} from './provider-create';

const validHotel: HotelValues = {
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  countryCode: 'EG',
  cityId: 'cairo',
  description: '',
  starClass: '',
  amenities: '',
};

describe('FLT-01 airline form schema', () => {
  it('accepts a name and a 2 or 3 character code, trimmed', () => {
    expect(
      airlineSchema.safeParse({ name: ' EgyptAir ', code: ' ms ' }).success,
    ).toBe(true);
    expect(
      airlineSchema.safeParse({ name: 'Mini Air', code: 'A1B' }).success,
    ).toBe(true);
  });

  it.each([
    ['a name of one character', { name: 'E', code: 'MS' }, 'name'],
    [
      'a name over 100 characters',
      { name: 'x'.repeat(101), code: 'MS' },
      'name',
    ],
    ['a one character code', { name: 'EgyptAir', code: 'M' }, 'code'],
    ['a four character code', { name: 'EgyptAir', code: 'MS12' }, 'code'],
    ['a code with a symbol', { name: 'EgyptAir', code: 'M-' }, 'code'],
    ['an empty code', { name: 'EgyptAir', code: '  ' }, 'code'],
  ])('rejects %s', (_label, values, field) => {
    const result = airlineSchema.safeParse(values);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });

  it('builds the typed request body with the code in capitals', () => {
    expect(toAirlineBody({ name: ' EgyptAir ', code: ' ms ' })).toEqual({
      name: 'EgyptAir',
      code: 'MS',
    });
  });
});

describe('HTL-01 hotel form schema', () => {
  it('accepts the required fields only', () => {
    expect(hotelSchema.safeParse(validHotel).success).toBe(true);
  });

  it.each([
    ['a one character name', { name: 'N' }, 'name'],
    ['an address under 5 characters', { address: 'x' }, 'address'],
    ['an address over 200 characters', { address: 'x'.repeat(201) }, 'address'],
    ['no country', { countryCode: '' }, 'countryCode'],
    ['no city', { cityId: '' }, 'cityId'],
    [
      'a description over 2000 characters',
      { description: 'x'.repeat(2001) },
      'description',
    ],
    ['a star class of 6', { starClass: '6' }, 'starClass'],
    [
      'more than 30 amenities',
      { amenities: Array.from({ length: 31 }, (_, i) => `A${i}`).join(',') },
      'amenities',
    ],
    [
      'an amenity over 50 characters',
      { amenities: 'x'.repeat(51) },
      'amenities',
    ],
  ])('rejects %s', (_label, change, field) => {
    const result = hotelSchema.safeParse({ ...validHotel, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });

  it('counts amenities after repeats are removed', () => {
    const amenities = Array.from({ length: 30 }, (_, i) => `A${i}`)
      .concat(['a0', 'A1'])
      .join(',');
    expect(hotelSchema.safeParse({ ...validHotel, amenities }).success).toBe(
      true,
    );
  });

  it('leaves out every empty optional field of the request body', () => {
    expect(toHotelBody(validHotel)).toEqual({
      name: 'Nile View Hotel',
      address: '12 Corniche El Nil',
      cityId: 'cairo',
    });
  });

  it('sends the optional fields as the typed schema expects them', () => {
    expect(
      toHotelBody({
        ...validHotel,
        name: ' Nile View Hotel ',
        description: ' Riverside hotel. ',
        starClass: '4',
        amenities: 'WiFi, Pool\nwifi,  Breakfast ,',
      }),
    ).toEqual({
      name: 'Nile View Hotel',
      address: '12 Corniche El Nil',
      cityId: 'cairo',
      description: 'Riverside hotel.',
      starClass: 4,
      amenities: ['WiFi', 'Pool', 'Breakfast'],
    });
  });
});

describe('parseAmenities', () => {
  it('splits on commas and new lines, trims and drops empties and repeats', () => {
    expect(parseAmenities(' Pool ,\n\nSpa, pool,')).toEqual(['Pool', 'Spa']);
    expect(parseAmenities('')).toEqual([]);
  });
});

describe('withDuplicateCodeMessage', () => {
  it('words a taken code (409 DUPLICATE_KEY) for the code input, with or without field errors', () => {
    for (const fieldErrors of [undefined, { code: 'code already exists' }]) {
      const out = withDuplicateCodeMessage(
        new ApiError({
          status: 409,
          code: 'DUPLICATE_KEY',
          message: 'A record with this code already exists',
          fieldErrors,
        }),
      ) as ApiError;
      expect(out.status).toBe(409);
      expect(out.fieldErrors).toEqual({ code: DUPLICATE_CODE_MESSAGE });
    }
  });

  it('returns every other error unchanged', () => {
    const other = new ApiError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Oops',
    });
    expect(withDuplicateCodeMessage(other)).toBe(other);
    const plain = new Error('x');
    expect(withDuplicateCodeMessage(plain)).toBe(plain);
  });
});

describe('firstMessage', () => {
  it('finds a message on the error or on a list item', () => {
    expect(firstMessage({ message: 'Top', type: 'server' })).toBe('Top');
    expect(firstMessage([undefined, { message: 'Item 2' }])).toBe('Item 2');
    expect(firstMessage(undefined)).toBeUndefined();
    expect(firstMessage([])).toBeUndefined();
  });
});

describe('created provider mapping', () => {
  it('describes a new airline and hotel like the provider list does', () => {
    expect(
      airlineToProvider({
        id: 'a1',
        name: 'EgyptAir',
        code: 'MS',
        isActive: true,
      }),
    ).toEqual({
      id: 'a1',
      type: 'AIRLINE',
      name: 'EgyptAir',
      code: 'MS',
      cityId: null,
      isActive: true,
    });
    expect(
      hotelToProvider({
        id: 'h1',
        name: 'Nile',
        cityId: 'cairo',
        isActive: true,
      }),
    ).toEqual({
      id: 'h1',
      type: 'HOTEL',
      name: 'Nile',
      code: null,
      cityId: 'cairo',
      isActive: true,
    });
  });
});
