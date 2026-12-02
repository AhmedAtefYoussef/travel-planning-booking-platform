'use client';

import { Star } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/shared/lib/utils';
import { RATINGS, RATING_LABELS, starLabel } from '../model/review';

/**
 * Whole-star rating as a labelled radiogroup (GEN-02). Native radio inputs give the keyboard
 * behaviour for free: Tab enters the group, arrow keys move and select, focus is drawn on the star.
 */
export function StarRatingInput({
  value,
  onChange,
  labelId,
  describedBy,
  invalid,
}: {
  value: number;
  onChange: (rating: number) => void;
  /** Id of the element that names the group. */
  labelId: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required="true"
      className="flex items-center gap-1"
    >
      {RATINGS.map((n) => (
        <label
          key={n}
          className="cursor-pointer rounded-md p-0.5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
        >
          <input
            type="radio"
            name={name}
            value={n}
            checked={value === n}
            onChange={() => onChange(n)}
            aria-label={starLabel(n)}
            className="sr-only"
          />
          <Star
            aria-hidden="true"
            className={cn(
              'size-7',
              n <= value
                ? 'fill-warning text-warning'
                : 'text-muted-foreground',
            )}
          />
        </label>
      ))}
      <span className="ml-2 text-sm text-muted-foreground">
        {value > 0 ? RATING_LABELS[value] : 'Choose a rating'}
      </span>
    </div>
  );
}

/** Read-only stars with one spoken summary ("Rated 4 out of 5"). */
export function StarRatingDisplay({
  rating,
  summary,
}: {
  rating: number;
  summary: string;
}) {
  return (
    <span role="img" aria-label={summary} className="inline-flex gap-0.5">
      {RATINGS.map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn(
            'size-5',
            n <= rating ? 'fill-warning text-warning' : 'text-muted-foreground',
          )}
        />
      ))}
    </span>
  );
}
