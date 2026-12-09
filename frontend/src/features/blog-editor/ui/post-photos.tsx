'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Spinner } from '@/shared/ui/spinner';
import { removeImage, uploadImages } from '../api/editor-api';
import { refreshPublicPost } from '../api/refresh-post.action';
import { checkImages, IMAGES_MAX, imageIdOf } from '../model/editor';

/** The API's reason for refusing photos: the images field error when there is one (GEN-08). */
function uploadProblem(error: unknown): string {
  if (isApiError(error)) {
    const key = Object.keys(error.fieldErrors).find((k) =>
      k.startsWith('images'),
    );
    if (key) return error.fieldErrors[key];
  }
  return describeApiError(error).message;
}

/**
 * BLG-10: the photos on an existing post. The author adds JPG or PNG photos of up to 5 MB, at most 5
 * on the post in all (GEN-08), and removes any of them after confirming (GEN-03). Each change is saved
 * at once and the public page is refreshed.
 */
export function PostPhotos({
  post,
}: {
  post: { id: string; title: string; images: string[] };
}) {
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const full = post.images.length >= IMAGES_MAX;

  async function done(message: string) {
    await refreshPublicPost(post.id).catch(() => {
      // The public page expires on its own within minutes.
    });
    toast.success(message);
    router.refresh();
  }

  async function add(files: File[]) {
    if (files.length === 0) return;
    const check = checkImages(files, post.images.length);
    setProblem(check);
    if (check) return;
    setUploading(true);
    try {
      await uploadImages(post.id, files);
      await done(files.length === 1 ? 'Photo added.' : 'Photos added.');
    } catch (error) {
      setProblem(uploadProblem(error));
    } finally {
      setUploading(false);
    }
  }

  async function remove(url: string) {
    try {
      await removeImage(post.id, imageIdOf(url));
    } catch (error) {
      // ConfirmDialog shows this message and stays open.
      throw new Error(describeApiError(error).message);
    }
    setProblem(null);
    await done('Photo removed.');
  }

  return (
    <section aria-labelledby={`${inputId}-heading`} className="grid gap-3">
      <div className="grid gap-1">
        <h2 id={`${inputId}-heading`} className="text-lg font-semibold">
          Photos
        </h2>
        <p id={`${inputId}-rules`} className="text-sm text-muted-foreground">
          JPG or PNG, up to 5 MB each, {post.images.length} of {IMAGES_MAX} on
          this post. Changes here are saved straight away.
        </p>
      </div>

      {post.images.length > 0 ? (
        <ul
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
          aria-label="Photos on this post"
        >
          {post.images.map((url, index) => (
            <li
              key={url}
              className="grid overflow-hidden rounded-lg border bg-card"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- user uploads served by the API, sizes unknown */}
              <img
                src={url}
                alt={`Photo ${index + 1} of ${post.images.length} in "${post.title}"`}
                className="aspect-[4/3] w-full bg-muted object-cover"
              />
              <ConfirmDialog
                trigger={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="m-1 justify-self-start"
                    aria-label={`Remove photo ${index + 1}`}
                  >
                    <Trash2 aria-hidden="true" />
                    Remove
                  </Button>
                }
                title="Remove this photo?"
                description="It is deleted from the post for everyone. You can upload it again later."
                confirmLabel="Remove photo"
                destructive
                onConfirm={() => remove(url)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No photos yet.</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          className="sr-only"
          disabled={uploading || full}
          onChange={(event) => {
            void add(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={uploading || full}
          aria-describedby={`${inputId}-rules`}
          onClick={() => input.current?.click()}
        >
          {uploading ? (
            <Spinner label="Uploading" />
          ) : (
            <ImagePlus aria-hidden="true" />
          )}
          {uploading ? 'Uploading...' : 'Add photos'}
        </Button>
        {full ? (
          <p className="text-sm text-muted-foreground">
            Remove a photo to add another.
          </p>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
