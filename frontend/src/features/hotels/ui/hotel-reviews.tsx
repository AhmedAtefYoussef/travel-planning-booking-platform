import { MessageSquare, Star } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { ReportAction } from '@/features/moderation';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import type { HotelReviews as Reviews } from '../api/details.server';

type HotelReviewsProps = {
  reviews: Reviews;
  /** The link for a reviews page, keeping the rest of this page's URL. */
  hrefFor: (page: number) => string;
};

const reviewDate = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** HTL-24 rating summary and reviews, newest first, 10 per page (GEN-05). Server-safe. */
export function HotelReviews({ reviews, hrefFor }: HotelReviewsProps) {
  const { ratingAvg, ratingCount, items } = reviews;
  return (
    <section aria-labelledby="reviews-heading" className="grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="reviews-heading" className="text-lg font-semibold">
          Reviews
        </h2>
        {ratingCount > 0 ? (
          <p className="text-sm">
            <span className="text-lg font-semibold">
              {ratingAvg.toFixed(1)}
            </span>{' '}
            / 5 from {ratingCount} review{ratingCount === 1 ? '' : 's'}
          </p>
        ) : null}
      </div>

      {ratingCount === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No reviews yet"
          description="Guests can review this hotel after their stay."
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="This page is past the end of the reviews"
          description="Go back to the first page to read them."
          action={
            <Link
              href={hrefFor(1) as Route}
              className={buttonVariants({ variant: 'outline' })}
            >
              Go to the first page
            </Link>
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
              {review.reply ? (
                <div className="grid gap-1 rounded-lg bg-muted/50 p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Reply from the hotel ·{' '}
                    {reviewDate.format(new Date(review.reply.repliedAt))}
                  </p>
                  <p className="text-sm leading-relaxed whitespace-pre-line">
                    {review.reply.text}
                  </p>
                </div>
              ) : null}
              <div className="flex justify-end">
                <ReportAction
                  targetType="REVIEW"
                  targetId={review.id}
                  authorId={review.author.id}
                  itemName={`review by ${review.author.name}`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={reviews.page}
        totalPages={reviews.totalPages}
        hrefFor={hrefFor}
      />
    </section>
  );
}
