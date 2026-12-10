import type { Metadata } from 'next';
import { NewRoomForm } from '@/features/hotel-dashboard';
import { assignedHotelId } from '@/features/hotel-dashboard/server';
import { publicEnv } from '@/shared/config/env';
import { ROUTES } from '@/shared/config/routes';
import { BackLink } from '@/shared/ui/back-link';
import { Card, CardContent } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Add a room',
  robots: { index: false },
};

const ROOMS = `${ROUTES.hotelDashboard}/rooms`;

/** FE-09 add a room (HTL-03). Dynamic SSR for the session check; the form is a Client Component. */
export default async function NewRoomPage() {
  const hotelId = await assignedHotelId(`${ROOMS}/new`);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <BackLink href={ROOMS}>Back to rooms</BackLink>
      <PageHeader
        title="Add a room"
        description="The room starts active with no bookable dates. You'll add them next."
      />
      <Card className="max-w-3xl">
        <CardContent>
          <NewRoomForm
            hotelId={hotelId}
            currency={publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY}
            roomsHref={ROOMS}
          />
        </CardContent>
      </Card>
    </main>
  );
}
