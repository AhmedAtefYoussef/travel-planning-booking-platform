'use client';

import { formatCalendarDate } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ratingSummary } from '../model/review';
import type { HotelReview } from '../model/types';
import { StarRatingDisplay } from './star-rating-input';

/** The guest's own review with Edit and Delete (HTL-23, GEN-03: delete asks first). */
export function ReviewDisplay({
  review,
  onEdit,
  onDelete,
}: {
  review: HotelReview;
  onEdit: () => void;
  /** Rejects with an Error whose message the dialog shows. */
  onDelete: () => Promise<void>;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <StarRatingDisplay
          rating={review.rating}
          summary={ratingSummary(review.rating)}
        />
        <span className="text-sm text-muted-foreground">
          Last updated {formatCalendarDate(review.updatedAt.slice(0, 10))}
        </span>
      </div>
      {review.text ? (
        <p className="text-sm break-words whitespace-pre-line">{review.text}</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          You rated this stay without a written review.
        </p>
      )}
      {review.reply ? (
        <div className="grid gap-1 rounded-lg border-l-4 border-primary bg-muted/50 p-3 text-sm">
          <p className="font-medium">Reply from the hotel</p>
          <p className="break-words whitespace-pre-line">{review.reply.text}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={onEdit}>
          Edit review
        </Button>
        <ConfirmDialog
          trigger={
            <Button type="button" variant="outline">
              Delete review
            </Button>
          }
          title="Delete your review?"
          description="Your rating and text are removed and the hotel's average rating is updated. You can write a new review afterwards."
          confirmLabel="Delete review"
          destructive
          onConfirm={onDelete}
        />
      </div>
    </div>
  );
}
