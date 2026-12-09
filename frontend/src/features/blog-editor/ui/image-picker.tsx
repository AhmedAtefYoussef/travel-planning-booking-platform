'use client';

import { ImagePlus, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { Button } from '@/shared/ui/button';
import { checkImages, IMAGES_MAX } from '../model/editor';

/**
 * BLG-10 / GEN-08 for a new post: choose up to 5 JPG or PNG photos of up to 5 MB, see them before
 * saving and take any back out. They are uploaded with the post. A file outside the limits is never
 * added, and the reason is reported to the form.
 */
export function ImagePicker({
  files,
  onChange,
  onProblem,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  onProblem: (message: string | null) => void;
  disabled?: boolean;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const previews = useMemo(
    () => files.map((file) => URL.createObjectURL(file)),
    [files],
  );
  useEffect(
    () => () => previews.forEach((url) => URL.revokeObjectURL(url)),
    [previews],
  );

  function choose(chosen: File[]): void {
    const problem = checkImages(chosen, files.length);
    onProblem(problem);
    if (!problem) onChange([...files, ...chosen]);
  }

  return (
    <div className="grid gap-3">
      {files.length > 0 ? (
        <ul
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
          aria-label="Photos to upload"
        >
          {files.map((file, index) => (
            <li
              key={`${index}-${file.name}`}
              className="relative overflow-hidden rounded-lg border bg-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob URL) */}
              <img
                src={previews[index]}
                alt={`Photo ${index + 1}: ${file.name}`}
                className="aspect-[4/3] w-full object-cover"
              />
              <Button
                type="button"
                size="icon-xs"
                variant="secondary"
                className="absolute top-1.5 right-1.5"
                aria-label={`Remove photo ${file.name}`}
                disabled={disabled}
                onClick={() => {
                  onProblem(null);
                  onChange(files.filter((_, i) => i !== index));
                }}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          className="sr-only"
          disabled={disabled || files.length >= IMAGES_MAX}
          onChange={(event) => {
            choose(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || files.length >= IMAGES_MAX}
          onClick={() => input.current?.click()}
          aria-describedby={`${inputId}-rules`}
        >
          <ImagePlus aria-hidden="true" />
          Choose photos
        </Button>
        <p id={`${inputId}-rules`} className="text-sm text-muted-foreground">
          JPG or PNG, up to 5 MB each, {files.length} of {IMAGES_MAX} chosen.
        </p>
      </div>
    </div>
  );
}
