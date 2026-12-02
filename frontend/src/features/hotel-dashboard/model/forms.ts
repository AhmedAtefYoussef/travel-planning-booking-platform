/**
 * Hotel dashboard form rules (FE-09), mirroring the API's limits so the moderator sees problems
 * before saving (GEN-16). The API stays the authority (GEN-13) and its fieldErrors land on the same
 * inputs (GEN-02). Pure: no React, no fetch.
 */
import { z } from 'zod';

// HTL-01 profile ----------------------------------------------------------------------------

export const MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png'];

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters.'),
  address: z.string().trim().min(5, 'Enter at least 5 characters.'),
  cityId: z.string().min(1, 'Choose the city.'),
  description: z.string().trim(),
  /** '' means no star class; otherwise 1 to 5. */
  starClass: z.enum(['', '1', '2', '3', '4', '5'], {
    error: 'Choose 1 to 5 stars.',
  }),
  /** One amenity per line or separated by commas, as typed. */
  amenities: z.string(),
});
export type ProfileInput = z.input<typeof profileSchema>;

/** "WiFi, Pool\nGym" -> ["WiFi", "Pool", "Gym"]: trimmed, blanks and repeats dropped. */
export function parseAmenities(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[\n,]/)
    .map((a) => a.trim())
    .filter((a) => {
      const key = a.toLowerCase();
      if (!a || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** The PATCH /api/hotels/:id body for the profile form. */
export function toProfileBody(values: z.output<typeof profileSchema>) {
  return {
    name: values.name,
    address: values.address,
    cityId: values.cityId,
    description: values.description,
    amenities: parseAmenities(values.amenities),
    ...(values.starClass !== '' && { starClass: Number(values.starClass) }),
  };
}

/**
 * Why a batch of photos would be refused (GEN-08), or null: 1 to 5 JPG/PNG files of at most 5 MB
 * each, and never more than 5 photos on the hotel in all. The API also checks the file content.
 */
export function photosProblem(
  files: readonly { name: string; type: string; size: number }[],
  current: number,
): string | null {
  if (files.length === 0) return 'Choose at least one photo.';
  const room = MAX_PHOTOS - current;
  if (room <= 0)
    return `The hotel already has ${MAX_PHOTOS} photos. Delete one to add another.`;
  if (files.length > room)
    return `You can add ${room} more photo${room === 1 ? '' : 's'} (at most ${MAX_PHOTOS} in all).`;
  const wrongType = files.find((f) => !PHOTO_TYPES.includes(f.type));
  if (wrongType) return `${wrongType.name} is not a JPG or PNG image.`;
  const tooBig = files.find((f) => f.size > MAX_PHOTO_BYTES);
  if (tooBig) return `${tooBig.name} is larger than 5 MB.`;
  return null;
}

/** The id the API uses to delete an uploaded photo: the UUID in /uploads/hotels/<id>.png. */
export function uploadedImageId(url: string): string | null {
  const match = /\/uploads\/hotels\/([0-9a-f-]{36})\.(?:jpe?g|png)$/i.exec(url);
  return match ? match[1] : null;
}

// HTL-09 times and HTL-10 cancellation tiers ------------------------------------------------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAYS = /^\d{1,4}$/;
const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;
export const MAX_TIERS = 20;

export const policiesSchema = z
  .object({
    checkInTime: z.string().regex(TIME, 'Enter a time such as 14:00.'),
    checkOutTime: z.string().regex(TIME, 'Enter a time such as 12:00.'),
    cancellationTiers: z
      .array(
        z.object({
          daysBefore: z
            .string()
            .trim()
            .regex(DAYS, 'Enter whole days, 0 or more.')
            .transform(Number),
          refundPercent: z
            .string()
            .trim()
            .regex(PERCENT, 'Enter 0 to 100, up to two decimals.')
            .transform(Number)
            .refine((n) => n <= 100, 'Enter 0 to 100, up to two decimals.'),
        }),
      )
      .max(MAX_TIERS, `At most ${MAX_TIERS} tiers.`),
  })
  .superRefine(({ cancellationTiers: tiers }, ctx) => {
    const seen = new Set<number>();
    tiers.forEach((t, i) => {
      if (seen.has(t.daysBefore))
        ctx.addIssue({
          code: 'custom',
          path: ['cancellationTiers', i, 'daysBefore'],
          message: `${t.daysBefore} days is already used by another tier.`,
        });
      seen.add(t.daysBefore);
    });
  });
export type PoliciesInput = z.input<typeof policiesSchema>;
export type PoliciesValues = z.output<typeof policiesSchema>;

/** The refund N days before check-in under the HTL-10 rule (highest threshold not above N). */
export function refundFor(
  tiers: readonly { daysBefore: number; refundPercent: number }[],
  daysLeft: number,
): number {
  const applicable = tiers
    .filter((t) => t.daysBefore <= daysLeft)
    .sort((a, b) => b.daysBefore - a.daysBefore)[0];
  return applicable ? applicable.refundPercent : 0;
}
