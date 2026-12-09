import { describe, expect, it } from 'vitest';
import {
  parseAmenities,
  photosProblem,
  profileSchema,
  toProfileBody,
  uploadedImageId,
} from './forms';

const MB = 1024 * 1024;
const file = (name: string, type = 'image/png', size = MB) => ({
  name,
  type,
  size,
});

describe('hotel profile form (HTL-01)', () => {
  const valid = {
    name: 'Nile View',
    address: '12 Corniche El Nil',
    cityId: 'cairo',
    description: 'Riverside hotel.',
    starClass: '4',
    amenities: 'WiFi, Pool\nwifi\n Gym ',
  } as const;

  it('turns the form into the PATCH body', () => {
    const parsed = profileSchema.parse(valid);
    expect(toProfileBody(parsed)).toEqual({
      name: 'Nile View',
      address: '12 Corniche El Nil',
      cityId: 'cairo',
      description: 'Riverside hotel.',
      amenities: ['WiFi', 'Pool', 'Gym'],
      starClass: 4,
    });
    expect(
      toProfileBody(profileSchema.parse({ ...valid, starClass: '' })),
    ).not.toHaveProperty('starClass');
  });

  it('checks the API maxima: name, address, description and amenities', () => {
    const issues = (values: Record<string, string>) =>
      profileSchema
        .safeParse({ ...valid, ...values })
        .error?.issues.map((i) => i.path[0]);
    expect(issues({ name: 'n'.repeat(101) })).toEqual(['name']);
    expect(issues({ address: 'a'.repeat(201) })).toEqual(['address']);
    expect(issues({ description: 'd'.repeat(2001) })).toEqual(['description']);
    expect(
      issues({
        amenities: Array.from({ length: 31 }, (_, i) => `A${i}`).join(','),
      }),
    ).toEqual(['amenities']);
    expect(issues({ amenities: 'x'.repeat(51) })).toEqual(['amenities']);
    expect(
      issues({ name: 'n'.repeat(100), amenities: 'x'.repeat(50) }),
    ).toBeUndefined();
  });

  it('checks the API limits before saving', () => {
    const errors = profileSchema.safeParse({
      ...valid,
      name: 'A',
      address: 'abc',
      cityId: '',
      starClass: '6',
    });
    expect(errors.success).toBe(false);
    const paths = errors.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(
      expect.arrayContaining(['name', 'address', 'cityId', 'starClass']),
    );
  });

  it('reads amenities from lines or commas, without blanks or repeats', () => {
    expect(parseAmenities('')).toEqual([]);
    expect(parseAmenities('Spa,,\n Spa ,Bar')).toEqual(['Spa', 'Bar']);
  });
});

describe('hotel photos (GEN-08)', () => {
  it('accepts 1 to 5 JPG or PNG files up to 5 MB', () => {
    expect(
      photosProblem([file('a.png'), file('b.jpg', 'image/jpeg')], 0),
    ).toBeNull();
  });

  it('refuses a GIF, a 6 MB file and an empty choice', () => {
    expect(photosProblem([file('a.gif', 'image/gif')], 0)).toMatch(
      /not a JPG or PNG/,
    );
    expect(photosProblem([file('big.png', 'image/png', 6 * MB)], 0)).toMatch(
      /larger than 5 MB/,
    );
    expect(photosProblem([], 0)).toMatch(/at least one/);
  });

  it('never lets the hotel go past 5 photos', () => {
    expect(photosProblem([file('a.png')], 5)).toMatch(/already has 5/);
    expect(photosProblem([file('a.png'), file('b.png')], 4)).toMatch(
      /1 more photo/,
    );
  });

  it('finds the id of an uploaded photo, not of an outside link', () => {
    const id = '3f2b8c1e-5d4a-4b7f-9e2a-1c3d5e7f9a0b';
    expect(uploadedImageId(`/uploads/hotels/${id}.png`)).toBe(id);
    expect(
      uploadedImageId(`http://localhost:3000/uploads/hotels/${id}.jpg`),
    ).toBe(id);
    expect(uploadedImageId('https://example.com/photo.png')).toBeNull();
  });
});
