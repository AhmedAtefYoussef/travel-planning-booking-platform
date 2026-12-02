import type { Route } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  formatCalendarDate,
  formatInZone,
  formatMoney,
} from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { StatusBadge, type BookingStatus } from '@/shared/ui/status-badge';
import { rowHref } from '../model/hrefs';
import { plural } from '../model/labels';
import type { BookingKind } from '../model/params';
import type { FlightBookingRow, HotelBookingRow } from '../model/types';

type FrameProps = {
  kind: BookingKind;
  id: string;
  reference: string | null;
  status: BookingStatus;
  holdExpiresAt: string | null;
  totalMinor: number;
  currency: string;
  children: ReactNode;
};

/** What every row shares: reference or hold, status, total and the one link of the card. */
function CardFrame({
  kind,
  id,
  reference,
  status,
  holdExpiresAt,
  totalMinor,
  currency,
  children,
}: FrameProps) {
  const pending = status === 'PENDING_PAYMENT';
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">
            {reference ?? 'Awaiting payment'}
          </CardTitle>
          <StatusBadge status={status} />
        </div>
        {pending && holdExpiresAt ? (
          <p className="text-sm text-muted-foreground">
            Pay before {formatInZone(holdExpiresAt, 'UTC')}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {children}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-lg font-semibold tabular-nums">
            {formatMoney(totalMinor, currency)}
          </p>
          <Button asChild variant={pending ? 'default' : 'outline'} size="sm">
            <Link href={rowHref(kind, { id, status }) as Route}>
              {pending ? 'Pay now' : 'View details'}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** One flight booking (FLT-25): every segment with the airports' local times (GEN-06). */
export function FlightBookingCard({ booking }: { booking: FlightBookingRow }) {
  return (
    <CardFrame
      kind="flights"
      id={booking.id}
      reference={booking.reference}
      status={booking.status}
      holdExpiresAt={booking.holdExpiresAt}
      totalMinor={booking.totalMinor}
      currency={booking.currency}
    >
      <ul className="space-y-3">
        {booking.segments.map((s, i) => (
          <li key={`${s.flightNumber}-${i}`} className="space-y-0.5">
            <p className="flex flex-wrap items-center gap-1.5 font-medium">
              <span>{s.flightNumber}</span>
              <span>{s.from}</span>
              <ArrowRight className="size-4" aria-label="to" />
              <span>{s.to}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              Departs {formatInZone(s.departureUtc, s.departureTimeZone)} ·
              arrives {formatInZone(s.arrivalUtc, s.arrivalTimeZone)}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        {booking.cabinClass} · {plural(booking.passengerCount, 'passenger')}
      </p>
    </CardFrame>
  );
}

/** One hotel reservation (HTL-20): stay dates are the hotel's calendar days. */
export function HotelBookingCard({ booking }: { booking: HotelBookingRow }) {
  const { adults, children } = booking.guests;
  return (
    <CardFrame
      kind="hotels"
      id={booking.id}
      reference={booking.reference}
      status={booking.status}
      holdExpiresAt={booking.holdExpiresAt}
      totalMinor={booking.totalMinor}
      currency={booking.currency}
    >
      <p className="font-medium">{booking.hotelName}</p>
      <p className="text-sm text-muted-foreground">
        {formatCalendarDate(booking.checkIn)} to{' '}
        {formatCalendarDate(booking.checkOut)} ·{' '}
        {plural(booking.nights, 'night')}
      </p>
      <p className="text-sm text-muted-foreground">
        {plural(booking.rooms.length, 'room')} · {plural(adults, 'adult')}
        {children > 0 ? `, ${plural(children, 'child', 'children')}` : ''}
      </p>
    </CardFrame>
  );
}
