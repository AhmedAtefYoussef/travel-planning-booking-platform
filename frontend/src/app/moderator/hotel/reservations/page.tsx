import type { Metadata } from 'next';
import { Suspense } from 'react';
import {
  pageParam,
  parseReservationFilter,
  ReservationsList,
} from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getHotelReservations,
} from '@/features/hotel-dashboard/server';
import { ROUTES } from '@/shared/config/routes';
import { ListSkeleton } from '@/shared/ui/list-skeleton';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Reservations',
  robots: { index: false },
};

const BASE = `${ROUTES.hotelDashboard}/reservations`;

/**
 * FE-09 reservations (HTL-22). Rendering: dynamic SSR per request (private, cookie-scoped data,
 * brief section 9). The status filter and page live in the URL.
 */
export default async function HotelReservationsPage({
  searchParams,
}: PageProps<'/moderator/hotel/reservations'>) {
  const hotelId = await assignedHotelId(BASE);
  const params = await searchParams;
  const filter = parseReservationFilter(params);
  const page = pageParam(params);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Reservations"
        description="Who is staying, when, in which rooms and for how much. Latest check-in first."
      />
      <Suspense fallback={<ListSkeleton label="Loading reservations" />}>
        <ReservationsSection hotelId={hotelId} page={page} filter={filter} />
      </Suspense>
    </main>
  );
}

/** The reservations list with its own loading state (GEN-04). */
async function ReservationsSection({
  hotelId,
  page,
  filter,
}: {
  hotelId: string;
  page: number;
  filter: ReturnType<typeof parseReservationFilter>;
}) {
  const reservations = await getHotelReservations(
    hotelId,
    page,
    filter || undefined,
  );
  return (
    <ReservationsList base={BASE} filter={filter} reservations={reservations} />
  );
}
