import type { Metadata } from 'next';
import { Suspense } from 'react';
import { parseWindow, RoomCalendar } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getRoomCalendar,
} from '@/features/hotel-dashboard/server';
import { ROUTES } from '@/shared/config/routes';
import { ListSkeleton } from '@/shared/ui/list-skeleton';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Room calendar',
  robots: { index: false },
};

const BASE = `${ROUTES.hotelDashboard}/calendar`;

/**
 * FE-09 room calendar (HTL-08). Rendering: dynamic SSR per request (private, cookie-scoped data that
 * changes with every booking, brief section 9). The window and page live in the URL.
 */
export default async function RoomCalendarPage({
  searchParams,
}: PageProps<'/moderator/hotel/calendar'>) {
  const hotelId = await assignedHotelId(BASE);
  const window = parseWindow(await searchParams);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Room calendar"
        description="Each room's status for every night, in your hotel's local dates. Booked nights show their reservation reference."
      />
      <Suspense fallback={<ListSkeleton label="Loading the calendar" />}>
        <CalendarSection hotelId={hotelId} window={window} />
      </Suspense>
    </main>
  );
}

/** The room calendar with its own loading state (GEN-04). */
async function CalendarSection({
  hotelId,
  window,
}: {
  hotelId: string;
  window: ReturnType<typeof parseWindow>;
}) {
  const rooms = await getRoomCalendar(hotelId, window);
  return <RoomCalendar base={BASE} window={window} rooms={rooms} />;
}
