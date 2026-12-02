import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HotelBookingDetail } from '@/features/bookings/server';

export const metadata: Metadata = {
  title: 'Hotel reservation',
  robots: { index: false },
};

const BOOKING_ID = /^[a-f0-9]{24}$/i;

/** Part 2 of FE-10 fills this slot with the cancel and review controls. */
function renderActions(): null {
  return null;
}

/**
 * Hotel reservation details (HTL-20, PAY-03); booking notifications link here. Rendering: Dynamic SSR,
 * because it is private, per user and cookie-authenticated.
 */
export default async function HotelBookingPage({
  params,
}: PageProps<'/bookings/hotels/[id]'>) {
  const { id } = await params;
  if (!BOOKING_ID.test(id)) notFound();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <HotelBookingDetail id={id} actions={renderActions} />
    </main>
  );
}
