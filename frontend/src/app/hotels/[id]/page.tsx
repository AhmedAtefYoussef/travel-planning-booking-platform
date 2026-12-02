import { ArrowLeft, BedDouble } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
  isHotelId,
  reviewsHref,
  reviewsPage,
  searchQuery,
} from '@/features/hotels';
import {
  getHotelDetails,
  getHotelReviews,
  HotelPolicies,
  HotelProfile,
  HotelReviews,
} from '@/features/hotels/server';
import { ROUTES } from '@/shared/config/routes';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Hotel details',
  description:
    'Photos, amenities, check-in times, cancellation policy and guest reviews of a hotel.',
};

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * FE-08 hotel details (HTL-02, HTL-09, HTL-10, HTL-24). Rendering (brief section 9): dynamic SSR.
 * The profile and reviews are public but live (a moderator can edit or deactivate the hotel, guests
 * add reviews), so they render per request inside Suspense and are never cached. Reviews have their
 * own boundary keyed by page, so paging through them never reloads the profile skeleton. The search
 * that led here stays in the URL, so "Back to results" returns to the same list.
 */
export default function HotelPage({
  params,
  searchParams,
}: PageProps<'/hotels/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8">
      <Suspense fallback={<ProfileSkeleton />}>
        <HotelSection
          params={params}
          searchParams={searchParams as Promise<SearchParams>}
        />
      </Suspense>
    </main>
  );
}

async function HotelSection({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isHotelId(id)) notFound();
  const details = await getHotelDetails(id);
  if (!details) notFound();

  const search = searchQuery(query);
  const page = reviewsPage(query);
  return (
    <>
      <Link
        href={(search ? `${ROUTES.hotels}?${search}` : ROUTES.hotels) as Route}
        className={buttonVariants({ variant: 'ghost', className: 'w-fit' })}
      >
        <ArrowLeft aria-hidden="true" />
        {search ? 'Back to results' : 'Search hotels'}
      </Link>
      <HotelProfile details={details} />
      <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section aria-labelledby="rooms-heading" className="grid gap-4">
          <h2 id="rooms-heading" className="text-lg font-semibold">
            Rooms
          </h2>
          {/* HTL-15 free rooms and the room picker that leads to checkout are the next FE-08 PR. */}
          <EmptyState
            icon={BedDouble}
            title="Rooms and booking coming soon"
            description="You will choose rooms for your dates here and continue to checkout."
          />
        </section>
        <HotelPolicies hotel={details.hotel} />
      </div>
      <Suspense key={`reviews:${page}`} fallback={<ReviewsSkeleton />}>
        <Reviews hotelId={id} page={page} query={query} />
      </Suspense>
    </>
  );
}

async function Reviews({
  hotelId,
  page,
  query,
}: {
  hotelId: string;
  page: number;
  query: SearchParams;
}) {
  const reviews = await getHotelReviews(hotelId, page);
  if (!reviews) return null;
  return (
    <HotelReviews
      reviews={reviews}
      hrefFor={(p) => reviewsHref(hotelId, query, p)}
    />
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading hotel" className="grid gap-4">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="aspect-[3/1] w-full rounded-xl" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

function ReviewsSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews" className="grid gap-3">
      <Skeleton className="h-6 w-32" />
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}
