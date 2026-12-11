import type { Metadata } from 'next';
import { HotelUnavailable, PoliciesForm } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getManagedHotel,
} from '@/features/hotel-dashboard/server';
import { cityTimeZone } from '@/shared/api/city-zones.server';
import { ROUTES } from '@/shared/config/routes';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';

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
  if (!hotel) return <HotelUnavailable />;
  const timeZone = await cityTimeZone(hotel.cityId);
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
          <PoliciesForm
            hotelId={hotel.id}
            current={hotel}
            timeZone={timeZone}
          />
        </CardContent>
      </Card>
    </main>
  );
}
