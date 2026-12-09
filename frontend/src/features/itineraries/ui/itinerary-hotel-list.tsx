import type { Route } from 'next';
import Link from 'next/link';
import { Hotel, Star } from 'lucide-react';
import { formatMoney } from '@/shared/lib/format';
import { buttonVariants } from '@/shared/ui/button';
import type { HotelItem } from '../api/itinerary-search.server';

/**
 * ITN-25: hotels with free rooms for a city group's dates, cheapest stay first as the API orders
 * them. Each opens the hotel page (FE-08) with the same city, dates, guests and rooms, where the
 * traveller picks rooms and books.
 */
export function ItineraryHotelList({
  hotels,
  nights,
  currency,
  hotelHref,
}: {
  hotels: readonly HotelItem[];
  nights: number;
  currency: string;
  hotelHref: (hotelId: string) => string;
}) {
  return (
    <ul className="grid gap-3">
      {hotels.map((hotel) => (
        <li
          key={hotel.hotelId}
          className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="grid min-w-0 gap-1">
            <h3 className="flex items-center gap-2 font-medium wrap-anywhere">
              <Hotel
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              {hotel.name}
            </h3>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <Star aria-hidden="true" className="size-3.5" />
              {hotel.averageRating !== null
                ? `${hotel.averageRating.toFixed(1)} average rating`
                : 'No reviews yet'}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <p className="text-sm">
              <span className="text-muted-foreground">From </span>
              <span className="text-base font-semibold">
                {formatMoney(hotel.fromPriceMinor, currency)}
              </span>
              <span className="text-muted-foreground">
                {' '}
                for {nights} {nights === 1 ? 'night' : 'nights'}
              </span>
            </p>
            <Link
              href={hotelHref(hotel.hotelId) as Route}
              className={buttonVariants({ size: 'sm' })}
            >
              See rooms
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
