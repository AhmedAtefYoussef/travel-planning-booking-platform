import { describe, expect, it } from 'vitest';
import {
  parseProvidersQuery,
  providerDetail,
  providerKind,
  providerOptionLabel,
  providersHref,
} from './providers-filters';

describe('parseProvidersQuery', () => {
  it('reads filters case-insensitively like the API', () => {
    expect(
      parseProvidersQuery({
        type: 'Airline',
        status: 'inactive',
        q: ' egypt ',
        page: '2',
      }),
    ).toEqual({
      filters: { type: 'airline', status: 'INACTIVE', q: 'egypt' },
      page: 2,
    });
  });

  it('drops invalid values', () => {
    expect(
      parseProvidersQuery({ type: 'car', status: 'GONE', q: 'x'.repeat(101) }),
    ).toEqual({ filters: {}, page: 1 });
  });
});

describe('providersHref', () => {
  it('builds a link with the filters', () => {
    expect(providersHref({ type: 'hotel', q: 'nile' }, 2)).toBe(
      '/admin/providers?type=hotel&q=nile&page=2',
    );
    expect(providersHref({})).toBe('/admin/providers');
  });
});

describe('provider labels', () => {
  const airline = {
    type: 'AIRLINE',
    name: 'EgyptAir',
    code: 'MS',
    cityId: null,
  } as const;
  const hotel = {
    type: 'HOTEL',
    name: 'Nile Palace',
    code: null,
    cityId: '6730c5f1e4b0a1b2c3d4e5aa',
  } as const;

  it('spells the type as the API path wants it', () => {
    expect(providerKind(airline)).toBe('airline');
    expect(providerKind(hotel)).toBe('hotel');
  });

  it('shows the airline code, or a short city reference for a hotel', () => {
    expect(providerDetail(airline)).toBe('MS');
    expect(providerDetail(hotel)).toBe('City …d4e5aa');
    expect(providerDetail({ code: null, cityId: null })).toBe('—');
  });

  it('builds the picker label from name and detail', () => {
    expect(providerOptionLabel(airline)).toBe('EgyptAir · MS');
    expect(providerOptionLabel(hotel)).toBe('Nile Palace · City …d4e5aa');
    expect(
      providerOptionLabel({ name: 'Solo', code: null, cityId: null }),
    ).toBe('Solo');
  });
});
