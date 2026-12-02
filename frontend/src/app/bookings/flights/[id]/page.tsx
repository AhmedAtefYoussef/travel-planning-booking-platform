import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FlightBookingDetail } from '@/features/bookings/server';

export const metadata: Metadata = {
  title: 'Flight booking',
  robots: { index: false },
};

const BOOKING_ID = /^[a-f0-9]{24}$/i;

/** Part 2 of FE-10 fills this slot with the cancel and review controls. */
function renderActions(): null {
  return null;
}

/**
 * Flight booking details (FLT-25, PAY-03); booking notifications link here. Rendering: Dynamic SSR,
 * because it is private, per user and cookie-authenticated.
 */
export default async function FlightBookingPage({
  params,
}: PageProps<'/bookings/flights/[id]'>) {
  const { id } = await params;
  if (!BOOKING_ID.test(id)) notFound();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <FlightBookingDetail id={id} actions={renderActions} />
    </main>
  );
}
