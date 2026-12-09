import { ArrowLeft } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import {
  BookableDates,
  RoomDatesForm,
  RoomDetailsForm,
  RoomStatusActions,
} from '@/features/hotel-dashboard';
import {
  assignedHotelId,
  getManagedRoom,
} from '@/features/hotel-dashboard/server';
import { publicEnv } from '@/shared/config/env';
import { ROUTES } from '@/shared/config/routes';
import { buttonVariants } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Manage room',
  robots: { index: false },
};

const ROOMS = `${ROUTES.hotelDashboard}/rooms`;

/**
 * FE-09 one room (HTL-04 to HTL-06): its numbers, bookable dates, blocked nights and status.
 * Dynamic SSR per request (private, cookie-scoped data); the forms are Client Components.
 */
export default async function ManageRoomPage({
  params,
}: PageProps<'/moderator/hotel/rooms/[roomId]'>) {
  const { roomId } = await params;
  const hotelId = await assignedHotelId(`${ROOMS}/${roomId}`);
  const room = await getManagedRoom(hotelId, roomId);
  const currency = publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Link
        href={ROOMS as Route}
        className={buttonVariants({ variant: 'ghost', className: 'w-fit' })}
      >
        <ArrowLeft aria-hidden="true" />
        All rooms
      </Link>
      <PageHeader
        title={`Room ${room.number}`}
        description={`${room.type} · ${room.isActive ? 'Active' : 'Inactive: hidden from travellers'}`}
        actions={
          <Link
            href={`${ROUTES.hotelDashboard}/calendar` as Route}
            className={buttonVariants({ variant: 'outline' })}
          >
            See it in the calendar
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Beds, guests and price</CardTitle>
          </CardHeader>
          <CardContent>
            {room.details ? (
              <RoomDetailsForm
                hotelId={hotelId}
                roomId={room.id}
                currency={currency}
                current={room.details}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Reactivate the room to see and change its beds, guests and
                price.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Bookable dates</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              The dates this room can be booked. Ranges can touch but not
              overlap; dates with a booking or a payment hold must stay
              bookable.
            </p>
            <BookableDates hotelId={hotelId} room={room} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Block or unblock nights</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Blocked nights can&apos;t be booked, e.g. for repairs. Booked or
              held nights can&apos;t be blocked.
            </p>
            <RoomDatesForm hotelId={hotelId} room={room} mode="blocks" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Room status</CardTitle>
          </CardHeader>
          <CardContent>
            <RoomStatusActions
              hotelId={hotelId}
              room={room}
              roomsHref={ROOMS}
            />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
