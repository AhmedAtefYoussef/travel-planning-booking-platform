import type { Route } from 'next';
import Link from 'next/link';
import { ArrowRight, Download } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatInZone, formatMoney } from '@/shared/lib/format';
import { payPath } from '@/features/checkout';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';
import { StatusBadge } from '@/shared/ui/status-badge';
import {
  loadFlightBooking,
  loadRefund,
  loadSegmentZones,
} from '../api/bookings.server';
import { canDownloadETicket, eTicketUrl } from '../model/hrefs';
import { maskDocument, passengerTypeLabel, plural } from '../model/labels';
import type { FlightBookingDetails } from '../model/types';
import { BackToBookings, DetailError, DetailSection } from './detail-parts';
import { RefundBlock } from './refund-block';

/**
 * One flight booking (FLT-25, PAY-03, GEN-06). Rendering: Dynamic SSR, because it is private, per user
 * and authorised by the session cookie. `actions` is the slot where cancel and review controls go.
 */
export async function FlightBookingDetail({
  id,
  actions,
}: {
  id: string;
  actions?: (booking: FlightBookingDetails) => ReactNode;
}) {
  const result = await loadFlightBooking(id);
  if (!result.ok)
    return <DetailError status={result.status} code={result.code} />;
  const booking = result.data;
  const [zones, refund] = await Promise.all([
    loadSegmentZones(booking.segments.map((s) => s.flightId)),
    booking.refund ? loadRefund(booking.refund.id) : null,
  ]);
  const pending = booking.status === 'PENDING_PAYMENT';
  const actionControls = actions ? actions(booking) : null;

  return (
    <div className="flex flex-col gap-6">
      <BackToBookings kind="flights" />
      <PageHeader
        title={booking.reference ?? 'Awaiting payment'}
        description={`Flight booking · booked ${formatInZone(booking.createdAt, 'UTC')}`}
        actions={
          <>
            <StatusBadge status={booking.status} />
            {pending ? (
              <Button asChild size="sm">
                <Link href={payPath('flight', booking.id) as Route}>
                  Pay now
                </Link>
              </Button>
            ) : null}
            {canDownloadETicket(booking.status) ? (
              <Button asChild variant="outline" size="sm">
                <a href={eTicketUrl(booking.id)} download>
                  <Download aria-hidden="true" />
                  Download e-ticket
                </a>
              </Button>
            ) : null}
          </>
        }
      />

      <DetailSection title="Flights">
        <ul className="space-y-4">
          {booking.segments.map((s, i) => {
            const zone = zones[s.flightId];
            return (
              <li key={`${s.flightId}-${i}`} className="space-y-0.5">
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  <span>{s.flightNumber}</span>
                  <span>{s.from}</span>
                  <ArrowRight className="size-4" aria-label="to" />
                  <span>{s.to}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Departs {formatInZone(s.departureUtc, zone?.from ?? 'UTC')} ·
                  arrives {formatInZone(s.arrivalUtc, zone?.to ?? 'UTC')}
                </p>
                <p className="text-sm text-muted-foreground">
                  {s.cabinClass} · {plural(s.seats, 'seat')}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          Times are in each airport&apos;s local time.
        </p>
      </DetailSection>

      <DetailSection title="Passengers">
        <ul className="grid gap-2 sm:grid-cols-2">
          {booking.passengers.map((p, i) => (
            <li key={i} className="text-sm">
              <span className="font-medium">
                {p.firstName} {p.lastName}
              </span>
              <span className="text-muted-foreground">
                {' '}
                · {passengerTypeLabel(p.type)}
                {p.documentNumber
                  ? ` · Document ${maskDocument(p.documentNumber)}`
                  : ''}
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
