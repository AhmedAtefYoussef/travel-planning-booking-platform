'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Spinner } from '@/shared/ui/spinner';
import {
  deleteHotelImage,
  updateHotel,
  uploadHotelImages,
} from '../api/mutations';
import { MAX_PHOTOS, photosProblem, uploadedImageId } from '../model/forms';

type PhotosManagerProps = {
  hotel: { id: string; name: string; photos: string[] };
};

/**
 * GEN-08 / HTL-01: the hotel's photos, at most 5. Files are checked before upload (type, size and
 * count) and again by the API, which also reads the file content. Deleting asks first (GEN-03).
 */
export function PhotosManager({ hotel }: PhotosManagerProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const full = hotel.photos.length >= MAX_PHOTOS;

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    const problem = photosProblem(files, hotel.photos.length);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await uploadHotelImages(hotel.id, files);
      toast.success(files.length === 1 ? 'Photo added' : 'Photos added');
      router.refresh();
    } catch (e) {
      setError(
        isApiError(e)
          ? (e.fieldErrors.images ?? describeApiError(e).message)
          : 'The photos could not be uploaded.',
      );
    } finally {
      setBusy(false);
    }
  }

  /**
   * An uploaded photo is deleted with its file. An outside link (older data; new photos can only be
   * uploaded) is dropped from the hotel's photo list, the only way to free its slot.
   */
  async function remove(url: string) {
    const imageId = uploadedImageId(url);
    if (imageId) await deleteHotelImage(hotel.id, imageId);
    else
      await updateHotel(hotel.id, {
        photos: hotel.photos.filter((p) => p !== url),
      });
    toast.success(imageId ? 'Photo deleted' : 'Photo link removed');
    router.refresh();
  }

  return (
    <div className="grid gap-3">
      {hotel.photos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No photos yet. Travellers see a placeholder until you add one.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {hotel.photos.map((src, i) => (
            <li key={src} className="grid gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- served by the API through the /uploads rewrite */}
              <img
                src={src}
                alt={`Photo ${i + 1} of ${hotel.name}`}
                className="aspect-video w-full rounded-lg object-cover"
              />
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Delete photo ${i + 1}`}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </Button>
                }
                title={`Delete photo ${i + 1}?`}
                description={
                  uploadedImageId(src)
                    ? 'Travellers will no longer see it, and the file is removed from the server. This cannot be undone.'
                    : 'This photo is a link to another website. Travellers will no longer see it; to show it again, upload the image.'
                }
                confirmLabel="Delete photo"
                destructive
                onConfirm={() => remove(src)}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-1">
        <input
          ref={input}
          id="hotel-photos"
          type="file"
          multiple
          accept="image/jpeg,image/png"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onChange}
        />
        <div>
          <Button
            type="button"
            variant="outline"
            aria-describedby="hotel-photos-hint"
            disabled={busy || full}
            onClick={() => input.current?.click()}
          >
            {busy ? <Spinner /> : <ImagePlus aria-hidden="true" />}
            Add photos
          </Button>
        </div>
        <p id="hotel-photos-hint" className="text-xs text-muted-foreground">
          JPG or PNG, up to 5 MB each. {hotel.photos.length} of {MAX_PHOTOS}{' '}
          used.
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
