import type { Route } from 'next';
import Link from 'next/link';
import { ArrowRight, Clock, Plane, Users } from 'lucide-react';
import { formatInZone, formatMoney } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { buttonVariants } from '@/shared/ui/button';
import type { FlightItem } from '../api/itinerary-search.server';

const CABIN_NAMES: Record<FlightItem['cabinClass'], string> = {
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'Premium economy',
  BUSINESS: 'Business',
  FIRST: 'First',
};

/** "2 h 35 min" from minutes. */
export function formatFlightDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/**
 * ITN-26: flights for one leg. Departure and arrival are shown in each airport's own time zone
 * (GEN-06). Each opens the flight page (FE-06) with the same passengers, where the traveller
 * reviews fares and books.
 */
export function ItineraryFlightList({
  flights,
  zones,
  currency,
  passengers,
  flightHref,
}: {
  flights: readonly FlightItem[];
  /** IATA code -> IANA time zone, from the airport list. */
  zones: ReadonlyMap<string, string>;
  currency: string;
  passengers: number;
  flightHref: (flightId: string) => string;
}) {
  const local = (iso: string, iata: string) =>
    formatInZone(iso, zones.get(iata) ?? 'UTC');

  return (
    <ul className="grid gap-3">
      {flights.map((f) => (
        <li
          key={`${f.flightId}-${f.cabinClass}`}
          className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground md:flex-row md:items-center md:justify-between"
        >
          <div className="grid min-w-0 gap-1.5">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              <Plane
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              {f.flightNumber}
              <Badge variant="secondary">{CABIN_NAMES[f.cabinClass]}</Badge>
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span>
                <span className="font-medium">{f.from}</span>{' '}
                <span className="text-muted-foreground">
                  {local(f.departureUtc, f.from)}
                </span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <span className="sr-only">to</span>
              <span>
                <span className="font-medium">{f.to}</span>{' '}
                <span className="text-muted-foreground">
                  {local(f.arrivalUtc, f.to)}
                </span>
              </span>
            </p>
            <p className="flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock aria-hidden="true" className="size-3.5" />
                {formatFlightDuration(f.durationMinutes)}
              </span>
              <span className="flex items-center gap-1">
                <Users aria-hidden="true" className="size-3.5" />
                {f.seatsLeft} {f.seatsLeft === 1 ? 'seat' : 'seats'} left
              </span>
            </p>
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <p className="text-sm">
              <span className="text-base font-semibold">
                {formatMoney(f.totalPriceMinor, currency)}
              </span>
              <span className="text-muted-foreground">
                {' '}
                for {passengers} {passengers === 1 ? 'passenger' : 'passengers'}
              </span>
            </p>
            <Link
              href={flightHref(f.flightId) as Route}
              className={buttonVariants({ size: 'sm' })}
            >
              View flight
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
