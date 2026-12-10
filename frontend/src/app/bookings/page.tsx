import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingListSkeleton } from '@/features/bookings';
import { BookingsView } from '@/features/bookings/server';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'My bookings',
  robots: { index: false },
};

/**
 * My bookings (FLT-25, HTL-20): `?kind=flights|hotels&group=UPCOMING|PAST|CANCELLED&page=`.
 * Rendering: Dynamic SSR, because the list is private, per user and cookie-authenticated; the
 * cookie readers sit inside Suspense (see features/bookings).
 */
export default function Page({ searchParams }: PageProps<'/bookings'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="My bookings"
        description="Your flight bookings and hotel reservations, with their status and refunds."
      />
      <Suspense fallback={<BookingListSkeleton />}>
        <BookingsView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
