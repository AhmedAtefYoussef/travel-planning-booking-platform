import type { Metadata } from 'next';
import { pageParam, ReviewsList } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getHotelReviews,
} from '@/features/hotel-dashboard/server';
import { ROUTES } from '@/shared/config/routes';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Reviews',
  robots: { index: false },
};

const BASE = `${ROUTES.hotelDashboard}/reviews`;

/**
 * FE-09 reviews (HTL-26): what guests wrote about the hotel, with a reply control on each. Rendering:
 * dynamic SSR per request (private, cookie-scoped session, brief section 9). The page lives in the URL.
 */
export default async function HotelReviewsPage({
  searchParams,
}: PageProps<'/moderator/hotel/reviews'>) {
  const hotelId = await assignedHotelId(BASE);
  const page = pageParam(await searchParams);
  const reviews = await getHotelReviews(hotelId, page);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Reviews"
        description="What guests wrote about your hotel. Reply once to each review; your reply shows under it on your hotel page."
      />
      <ReviewsList
        reviews={reviews}
        hrefFor={(p) => (p > 1 ? `${BASE}?page=${p}` : BASE)}
      />
    </main>
  );
}
