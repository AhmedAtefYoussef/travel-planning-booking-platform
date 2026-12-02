import type { Metadata } from 'next';
import { PoliciesForm } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getManagedHotel,
} from '@/features/hotel-dashboard/server';
import { ROUTES } from '@/shared/config/routes';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';
import { notFound } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Hotel policies',
  robots: { index: false },
};

/**
 * FE-09 policies: check-in/check-out times (HTL-09) and cancellation refund tiers (HTL-10).
 * Rendering: dynamic SSR per request (private, cookie-scoped data, brief section 9).
 */
export default async function HotelPoliciesPage() {
  const hotelId = await assignedHotelId(`${ROUTES.hotelDashboard}/policies`);
  const hotel = await getManagedHotel(hotelId);
  // A deactivated hotel is explained on the dashboard's first tab.
  if (!hotel) notFound();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Policies"
        description="Shown on your hotel page and accepted by travellers when they book. Reservations already made keep the policy they accepted."
      />
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Check-in, check-out and refunds</CardTitle>
        </CardHeader>
        <CardContent>
          <PoliciesForm hotelId={hotel.id} current={hotel} />
        </CardContent>
      </Card>
    </main>
  );
}
