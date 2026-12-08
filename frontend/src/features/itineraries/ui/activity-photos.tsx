'use client';

import { useId, useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { EmptyState } from '@/shared/ui/empty-state';
import { Spinner } from '@/shared/ui/spinner';
import {
  deleteActivityImage,
  uploadActivityImages,
} from '../api/itineraries-api';
import type { Activity } from '../model/days';
import { errorText, withErrorText } from '../model/error-text';
import {
  checkImages,
  IMAGE_ACCEPT,
  imageIdFromUrl,
  MAX_IMAGES,
} from '../model/images';

/**
 * ITN-12 / GEN-08: an activity's photos. Adds JPG or PNG photos (5 MB each, 5 per activity) after
 * checking them here, and removes a photo after confirmation (GEN-03). The API checks the files
 * again, including their real type, and refuses the whole batch on any problem.
 */
export function ActivityPhotos({
  activity,
  onChange,
}: {
  activity: Activity;
  onChange: (activity: Activity) => void;
}) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = activity.images.length;
  const full = count >= MAX_IMAGES;

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // choosing the same file again still fires a change
    if (files.length === 0) return;
    setError(null);
    const check = checkImages(files, count);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    setUploading(true);
    try {
      const updated = await uploadActivityImages(activity.id, check.files);
      onChange(updated);
      toast.success(
        check.files.length === 1
          ? 'Photo added.'
          : `${check.files.length} photos added.`,
      );
    } catch (err) {
      // The API names the file problem on `images`; anything else (session, network) gets the
      // shared description with its recovery hint (GEN-16).
      setError(
        (isApiError(err) ? err.fieldErrors.images : undefined) ??
          errorText(err),
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-4">
      <p id={hintId} className="text-sm text-muted-foreground">
        {count} of {MAX_IMAGES} photos. JPG or PNG, up to 5 MB each.
      </p>

      {count === 0 ? (
        <EmptyState
          title="No photos yet"
          description="Add up to five photos of this activity."
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {activity.images.map((src, i) => (
            <li key={src} className="relative">
              {/* Uploads are served by the API at /uploads (proxied by next.config.ts). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${activity.name}, photo ${i + 1}`}
                className="aspect-square w-full rounded-md border object-cover"
              />
              <ConfirmDialog
                trigger={
                  <Button
                    variant="secondary"
                    size="icon-sm"
                    aria-label={`Remove photo ${i + 1}`}
                    className="absolute top-1.5 right-1.5 shadow-sm"
                  >
                    <X aria-hidden="true" />
                  </Button>
                }
                title={`Remove photo ${i + 1}?`}
                description={`The photo is removed from “${activity.name}”.`}
                confirmLabel="Remove photo"
                destructive
                onConfirm={async () => {
                  try {
                    const updated = await deleteActivityImage(
                      activity.id,
                      imageIdFromUrl(src),
                    );
                    onChange(updated);
                    toast.success('Photo removed.');
                  } catch (e) {
                    throw withErrorText(e);
                  }
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <FormAlert message={error} />

      <div>
        <input
          ref={input}
          id={inputId}
          type="file"
          accept={IMAGE_ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={onFiles}
        />
        <Button
          type="button"
          variant="outline"
          disabled={full || uploading}
          aria-describedby={hintId}
          onClick={() => input.current?.click()}
        >
          {uploading ? (
            <Spinner label="Uploading" />
          ) : (
            <ImagePlus aria-hidden="true" />
          )}
          {full ? 'Photo limit reached' : 'Add photos'}
        </Button>
      </div>
    </div>
  );
}
