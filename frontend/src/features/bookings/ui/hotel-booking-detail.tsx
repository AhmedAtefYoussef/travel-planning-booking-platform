import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { payPath } from '@/features/checkout';
import {
  formatCalendarDate,
  formatInZone,
  formatMoney,
} from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';
import { StatusBadge } from '@/shared/ui/status-badge';
import { loadHotelBooking, loadRefund } from '../api/bookings.server';
import { plural } from '../model/labels';
import type { HotelBookingDetails } from '../model/types';
import { BackToBookings, DetailError, DetailSection } from './detail-parts';
import { RefundBlock } from './refund-block';

/**
 * One hotel reservation (HTL-20, PAY-03). Rendering: Dynamic SSR, because it is private, per user and
 * authorised by the session cookie. `actions` is the slot where cancel and review controls go.
 */
export async function HotelBookingDetail({
  id,
  actions,
}: {
  id: string;
  actions?: (booking: HotelBookingDetails) => ReactNode;
}) {
  const result = await loadHotelBooking(id);
  if (!result.ok)
    return <DetailError status={result.status} code={result.code} />;
  const booking = result.data;
  const refund = booking.refund ? await loadRefund(booking.refund.id) : null;
  const pending = booking.status === 'PENDING_PAYMENT';
  const actionControls = actions ? actions(booking) : null;

  return (
    <div className="flex flex-col gap-6">
      <BackToBookings kind="hotels" />
      <PageHeader
        title={booking.reference ?? 'Awaiting payment'}
        description={`Hotel reservation · booked ${formatInZone(booking.createdAt, 'UTC')}`}
        actions={
          <>
            <StatusBadge status={booking.status} />
            {pending ? (
              <Button asChild size="sm">
                <Link href={payPath('hotel', booking.id) as Route}>
                  Pay now
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <DetailSection title={booking.hotelName}>
        <p className="text-sm">
          {formatCalendarDate(booking.checkIn)} to{' '}
          {formatCalendarDate(booking.checkOut)} ·{' '}
          {plural(booking.nights, 'night')}
        </p>
        <p className="text-xs text-muted-foreground">
          Dates are in the hotel&apos;s local time ({booking.timeZone}).
        </p>
      </DetailSection>

      <DetailSection title="Rooms">
        <ul className="space-y-2">
          {booking.rooms.map((r) => (
            <li
              key={r.roomId}
              className="flex flex-wrap justify-between gap-x-4 text-sm"
            >
              <span>
                Room {r.roomNumber} · {plural(r.adults, 'adult')}
                {r.childrenAges.length > 0
                  ? `, ${plural(r.childrenAges.length, 'child', 'children')} (ages ${r.childrenAges.join(', ')})`
                  : ''}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {formatMoney(r.nightlyPriceMinor, booking.currency)} x{' '}
                {booking.nights} ={' '}
                <span className="font-medium text-foreground">
                  {formatMoney(r.subtotalMinor, booking.currency)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title="Price">
        <p className="flex items-baseline justify-between text-lg font-semibold">
          <span>Total</span>
          <span className="tabular-nums">
            {formatMoney(booking.totalMinor, booking.currency)}
          </span>
        </p>
      </DetailSection>

      {booking.refund ? (
        <RefundBlock
          refund={{
            status: refund?.status ?? booking.refund.status,
            amountMinor: refund?.amountMinor ?? booking.refund.amountMinor,
            currency: refund?.currency ?? booking.refund.currency,
            refundPercent: refund?.refundPercent,
          }}
        />
      ) : null}

      {actionControls ? (
        <section aria-label="Booking actions" data-slot="booking-actions">
          {actionControls}
        </section>
      ) : null}
    </div>
  );
}
