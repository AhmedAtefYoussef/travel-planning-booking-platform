'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Page } from '@/shared/api/types';
import { Button } from '@/shared/ui/button';
import type { FormFieldControlProps } from '@/shared/ui/form-field';
import { NativeSelect } from '@/shared/ui/native-select';
import { Spinner } from '@/shared/ui/spinner';
import { listMyItineraries } from '../api/editor-api';
import {
  itineraryOptionLabel,
  type MyItineraryOption,
  type MyPost,
} from '../model/editor';

const NEW_ITINERARY_PATH = '/itineraries/mine/new';

/**
 * BLG-13: "Attach itinerary". Lists the author's own itineraries (ITN-03, 10 per page, "Show more" for
 * the rest) in a select; the first option detaches. An itinerary already attached stays selectable even
 * when it is not on a loaded page. A private itinerary can be attached, but the picker says readers only
 * see it once it is public. Loading, empty and error states are shown; the choice is saved with the post.
 */
export function ItineraryPicker({
  control,
  value,
  onChange,
  attached,
  disabled,
}: {
  /** The id and aria wiring from FormField, put on the select. */
  control: FormFieldControlProps;
  /** Selected itinerary id, or null for none. */
  value: string | null;
  onChange: (itineraryId: string | null) => void;
  /** The card the post already shows (the author's view), so it can be listed before its page loads. */
  attached: MyPost['itinerary'] | undefined;
  disabled?: boolean;
}) {
  const [options, setOptions] = useState<MyItineraryOption[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const apply = useCallback((result: Page<MyItineraryOption>) => {
    setOptions((current) => [
      ...current,
      ...result.items.filter(
        (item) => !current.some((known) => known.id === item.id),
      ),
    ]);
    setPage(result.page);
    setTotalPages(result.totalPages);
  }, []);

  // First page on mount (loading starts true); state changes happen after the request resolves.
  useEffect(() => {
    let active = true;
    listMyItineraries(1)
      .then((result) => active && apply(result))
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [apply]);

  /** Later pages and retries, started by a button. */
  function load(next: number): void {
    setLoading(true);
    setFailed(false);
    listMyItineraries(next)
      .then(apply)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }

  const selected = options.find((item) => item.id === value);
  const extra =
    attached && value === attached.id && !selected ? attached : null;
  const empty = !loading && !failed && options.length === 0 && !extra;

  return (
    <div className="grid gap-2">
      <NativeSelect
        {...control}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
        disabled={disabled || (loading && options.length === 0)}
      >
        <option value="">
          {loading && options.length === 0
            ? 'Loading your itineraries…'
            : 'No itinerary attached'}
        </option>
        {extra ? (
          <option value={extra.id}>{itineraryOptionLabel(extra)}</option>
        ) : null}
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {itineraryOptionLabel(item)}
          </option>
        ))}
      </NativeSelect>

      {loading && options.length > 0 ? <Spinner label="Loading more" /> : null}

      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          Your itineraries could not be loaded.{' '}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => load(Math.max(page + 1, 1))}
          >
            Try again
          </Button>
        </p>
      ) : null}

      {empty ? (
        <p className="text-sm text-muted-foreground">
          You have no itineraries yet.{' '}
          <Link
            href={NEW_ITINERARY_PATH as Route}
            className="font-medium text-foreground underline underline-offset-2"
          >
            Plan one
          </Link>{' '}
          to show it on your posts.
        </p>
      ) : null}

      {!failed && page < totalPages ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => load(page + 1)}
          >
            Show more itineraries
          </Button>
        </div>
      ) : null}

      {selected?.visibility === 'PRIVATE' ? (
        <p role="status" className="text-sm text-muted-foreground">
          This itinerary is private. Readers will only see it on your post once
          you make it public.
        </p>
      ) : null}
    </div>
  );
}
