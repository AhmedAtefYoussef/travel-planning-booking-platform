import type { Metadata } from 'next';
import { ManagedReviewsList, pageParam } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getManagedReviews,
} from '@/features/hotel-dashboard/server';
import { ROUTES } from '@/shared/config/routes';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Reviews',
  robots: { index: false },
};

const BASE = `${ROUTES.hotelDashboard}/reviews`;

/**
 * HTL-26 (bonus) the hotel's reviews with the moderator's replies. Rendering: dynamic SSR per
 * request (cookie-scoped dashboard, and a new review or reply must show at once, brief section 9).
 * The page lives in the URL.
 */
export default async function HotelReviewsPage({
  searchParams,
}: PageProps<'/moderator/hotel/reviews'>) {
  const hotelId = await assignedHotelId(BASE);
  const page = pageParam(await searchParams);
  const reviews = await getManagedReviews(hotelId, page);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Reviews"
        description="What guests said after their stay, newest first. Your reply appears under the review on the hotel page."
      />
      <ManagedReviewsList
        reviews={reviews}
        hrefFor={(p) => (p === 1 ? BASE : `${BASE}?page=${p}`)}
      />
    </main>
  );
}
