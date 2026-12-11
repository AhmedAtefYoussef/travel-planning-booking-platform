import { Clock, Undo2 } from 'lucide-react';
import type { HotelDetails } from '../api/details.server';
import { zoneSuffix } from '@/shared/lib/format';
import { describeCancellation, stayTime } from '../model/details';

/** HTL-09 check-in/check-out times and the HTL-10 cancellation policy, in plain words. Server-safe. */
export function HotelPolicies({
  hotel,
  timeZone = null,
}: {
  hotel: HotelDetails['hotel'];
  /** The hotel's IANA time zone (GEN-06), named next to the times when known. */
  timeZone?: string | null;
}) {
  return (
    <section
      aria-labelledby="policies-heading"
      className="grid gap-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-6"
    >
      <h2 id="policies-heading" className="text-lg font-semibold">
        Policies
      </h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-2">
          <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <dt className="text-sm text-muted-foreground">Check-in from</dt>
            <dd className="font-medium">{stayTime(hotel.checkInTime)}</dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <dt className="text-sm text-muted-foreground">Check-out by</dt>
            <dd className="font-medium">{stayTime(hotel.checkOutTime)}</dd>
          </div>
        </div>
      </dl>
      <div className="flex items-start gap-2">
        <Undo2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div className="grid gap-1">
          <h3 className="text-sm text-muted-foreground">Cancellation</h3>
          <ul className="grid gap-1 text-sm">
            {describeCancellation(hotel.cancellationTiers).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Times are the hotel&apos;s local time{zoneSuffix(timeZone)}. Refunds
            are a share of the reservation total.
          </p>
        </div>
      </div>
    </section>
  );
}
