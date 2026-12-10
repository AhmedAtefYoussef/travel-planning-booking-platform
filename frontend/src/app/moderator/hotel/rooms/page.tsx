import type { Metadata } from 'next';
import { Suspense } from 'react';
import { pageParam, RoomsTable } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  listManagedRooms,
} from '@/features/hotel-dashboard/server';
import { publicEnv } from '@/shared/config/env';
import { ROUTES } from '@/shared/config/routes';
import { ListSkeleton } from '@/shared/ui/list-skeleton';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = { title: 'Rooms', robots: { index: false } };

const BASE = `${ROUTES.hotelDashboard}/rooms`;

/**
 * FE-09 rooms (HTL-03 to HTL-06). Rendering: dynamic SSR per request (private, cookie-scoped data,
 * brief section 9). Inactive rooms are listed too, so they can be reactivated.
 */
export default async function HotelRoomsPage({
  searchParams,
}: PageProps<'/moderator/hotel/rooms'>) {
  const hotelId = await assignedHotelId(BASE);
  const page = pageParam(await searchParams);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Rooms"
        description="Add rooms, set the dates they can be booked, block nights, and deactivate or delete rooms."
      />
      <Suspense fallback={<ListSkeleton label="Loading rooms" />}>
        <RoomsSection hotelId={hotelId} page={page} />
      </Suspense>
    </main>
  );
}

/** The rooms table with its own loading state (GEN-04). */
async function RoomsSection({
  hotelId,
  page,
}: {
  hotelId: string;
  page: number;
}) {
  const rooms = await listManagedRooms(hotelId, page);
  return (
    <RoomsTable
      base={BASE}
      rooms={rooms}
      currency={publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY}
    />
  );
}
