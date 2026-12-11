import { MessageSquare, Star } from 'lucide-react';
import { formatCalendarDate } from '@/shared/lib/format';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import type { ManagedReviews } from '../api/dashboard.server';
import { ReviewReplyForm } from './review-reply-form';

type ManagedReviewsListProps = {
  reviews: ManagedReviews;
  hrefFor: (page: number) => string;
};

/**
 * HTL-26: the hotel's reviews, newest first, 10 per page (GEN-05), each with the hotel's reply or a
 * box to write one. Reviews hidden by an admin (GEN-10) are not listed. Server-rendered; only the
 * reply forms run in the browser.
 */
export function ManagedReviewsList({
  reviews,
  hrefFor,
}: ManagedReviewsListProps) {
  if (reviews.ratingCount === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="No reviews yet"
        description="Guests can review the hotel after their stay. Their reviews will appear here for you to answer."
      />
    );
  }
  const unanswered = reviews.items.filter((r) => !r.reply).length;
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        {reviews.ratingAvg.toFixed(1)} / 5 from {reviews.ratingCount} review
        {reviews.ratingCount === 1 ? '' : 's'}.{' '}
        {unanswered > 0
          ? `${unanswered} on this page ${unanswered === 1 ? 'has' : 'have'} no reply yet.`
          : 'Every review on this page has a reply.'}
      </p>
      {reviews.items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="This page is past the end of the reviews"
          description="Go back to the first page."
        />
      ) : (
        <ul className="grid gap-3">
          {reviews.items.map((review) => (
            <li
              key={review.id}
              className="grid gap-3 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">{review.author.name}</span>
                <span className="text-muted-foreground">
                  {formatCalendarDate(review.createdAt.slice(0, 10))}
                </span>
              </div>
              <p
                role="img"
                aria-label={`Rated ${review.rating} out of 5`}
                className="flex gap-0.5"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    aria-hidden="true"
                    className={
                      n <= review.rating
                        ? 'size-4 fill-current text-amber-500'
                        : 'size-4 text-muted-foreground'
                    }
                  />
                ))}
              </p>
              {review.text ? (
                <p className="leading-relaxed whitespace-pre-line">
                  {review.text}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  A rating without a written review.
                </p>
              )}
              <ReviewReplyForm
                reviewId={review.id}
                authorName={review.author.name}
                reply={review.reply}
              />
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={reviews.page}
        totalPages={reviews.totalPages}
        hrefFor={hrefFor}
      />
    </div>
  );
}
