import { ValidateBy, ValidationOptions } from 'class-validator';

/** Public folders under /uploads/ (GEN-08), one per kind of entity that has images. */
export type UploadFolder = 'posts' | 'activities' | 'hotels' | 'airlines';

const UUID_V4 =
  '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';

/**
 * The only shape a stored upload URL can take: /uploads/<folder>/<uuid v4>.<jpg|png>. Nothing else
 * (no "..", no query, no other extension) ever matches, so a matching URL maps to exactly one file.
 */
export function localUploadUrlPattern(
  folders: readonly UploadFolder[],
): RegExp {
  return new RegExp(
    `^/uploads/(${folders.join('|')})/(${UUID_V4})\\.(jpg|png)$`,
  );
}

/**
 * An image link: only a file this backend stored for `folder` (GEN-08), i.e. a URL the upload
 * endpoint returned. External http(s) links are rejected so every new image has passed the JPG/PNG,
 * 5 MB and stored-on-server checks. Used by the hotel photos (HTL-01) and the airline logo (FLT-01).
 * It validates DTO input only: legacy external URLs already stored are still read and served as is.
 */
export function IsImageUrl(
  folder: UploadFolder,
  options?: ValidationOptions,
): PropertyDecorator {
  const local = localUploadUrlPattern([folder]);
  return ValidateBy(
    {
      name: 'isImageUrl',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && local.test(value),
      },
    },
    options,
  );
}
