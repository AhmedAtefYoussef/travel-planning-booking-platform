import { MessageSquare, Star } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import type { HotelReviews } from '../api/dashboard.server';
import { ReviewReply } from './review-reply';

type ReviewsListProps = {
  reviews: HotelReviews;
  /** The link for a reviews page. */
  hrefFor: (page: number) => string;
};

const reviewDate = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

/**
 * HTL-26: the hotel's reviews, newest first, 10 per page (GEN-05), each with the moderator's reply
 * control. The list is server-rendered; only the reply control is a Client Component.
 */
export function ReviewsList({ reviews, hrefFor }: ReviewsListProps) {
  const { items } = reviews;
  return (
    <div className="grid gap-4">
      {items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={
            reviews.total > 0
              ? 'This page is past the end of the reviews'
              : 'No reviews yet'
          }
          description={
            reviews.total > 0
              ? 'Go back to the first page.'
              : 'Guests can review the hotel after their stay; you can answer them here.'
          }
          action={
            reviews.total > 0 ? (
              <Link
                href={hrefFor(1) as Route}
                className={buttonVariants({ variant: 'outline' })}
              >
                Go to the first page
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-3">
          {items.map((review) => (
            <li
              key={review.id}
              className="grid gap-2 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">{review.author.name}</span>
                <span className="text-muted-foreground">
                  {reviewDate.format(new Date(review.createdAt))}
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
              ) : null}
              <ReviewReply review={review} />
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
