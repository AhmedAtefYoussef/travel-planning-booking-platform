/** GEN-08: JPG or PNG, at most 5 MB each, at most 5 images per activity. */
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png'] as const;
/** For the file input's `accept`: types and extensions, so every OS file picker filters correctly. */
export const IMAGE_ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png';

export type ImageCheck =
  { ok: true; files: File[] } | { ok: false; message: string };

function isAcceptedType(file: File): boolean {
  if ((ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type))
    return true;
  // Some systems leave the type empty; fall back to the extension. The API reads the real type
  // from the file content anyway (GEN-13).
  return file.type === '' && /\.(jpe?g|png)$/i.test(file.name);
}

/**
 * Checks a chosen batch against GEN-08 before uploading, so the traveller gets an immediate,
 * specific message. The API applies the same rules and refuses the whole batch on any problem.
 */
export function checkImages(
  files: readonly File[],
  existingCount: number,
): ImageCheck {
  if (files.length === 0) return { ok: false, message: 'Choose a photo.' };
  const room = MAX_IMAGES - existingCount;
  if (room <= 0)
    return {
      ok: false,
      message: `An activity has at most ${MAX_IMAGES} photos. Remove one first.`,
    };
  if (files.length > room)
    return {
      ok: false,
      message: `You can add ${room} more ${room === 1 ? 'photo' : 'photos'} (at most ${MAX_IMAGES} per activity).`,
    };
  const wrongType = files.find((f) => !isAcceptedType(f));
  if (wrongType)
    return {
      ok: false,
      message: `"${wrongType.name}" is not a JPG or PNG image.`,
    };
  const tooBig = files.find((f) => f.size > MAX_IMAGE_BYTES);
  if (tooBig)
    return {
      ok: false,
      message: `"${tooBig.name}" is larger than 5 MB.`,
    };
  return { ok: true, files: [...files] };
}

/**
 * The image id the API expects in DELETE /api/activities/:id/images/:imageId: the file name of its
 * URL without the extension (/uploads/activities/<uuid>.jpg -> <uuid>).
 */
export function imageIdFromUrl(url: string): string {
  const file = url.split('?')[0].split('/').pop() ?? '';
  return file.replace(/\.[^.]+$/, '');
}
