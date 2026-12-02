import { ShieldOff } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PhotosManager, ProfileForm } from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getManagedHotel,
} from '@/features/hotel-dashboard/server';
import { listDestinations } from '@/features/hotels/server';
import { ROUTES } from '@/shared/config/routes';
import { buttonVariants } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Hotel dashboard',
  robots: { index: false },
};

/**
 * FE-09 overview: the hotel profile (HTL-01) and its photos (GEN-08). Rendering: dynamic SSR per
 * request (private, cookie-scoped data, brief section 9) inside the section layout's Suspense; the
 * city list is the cached reference data from hotel search. The forms are Client Components.
 */
export default async function HotelDashboardPage() {
  const hotelId = await assignedHotelId();
  const [hotel, destinations] = await Promise.all([
    getManagedHotel(hotelId),
    listDestinations(),
  ]);
  if (!hotel) return <Deactivated />;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title={hotel.name}
        description="The profile and photos travellers see on your hotel page."
        actions={
          <Link
            href={`/hotels/${hotel.id}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            View as a traveller
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Hotel details</CardTitle>
          </CardHeader>
          <CardContent>
            <ProfileForm hotel={hotel} destinations={destinations} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Photos</CardTitle>
          </CardHeader>
          <CardContent>
            <PhotosManager hotel={hotel} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

/** ACC-15: an admin deactivated the hotel, so the API hides it and refuses every change. */
function Deactivated() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <EmptyState
        icon={ShieldOff}
        title="Your hotel is not available"
        description="An admin has deactivated it, so travellers cannot find it and it cannot be changed. Contact the platform admin to have it reactivated."
        action={
          <Link
            href={ROUTES.home}
            className={buttonVariants({ variant: 'outline' })}
          >
            Back to the home page
          </Link>
        }
      />
    </main>
  );
}
