import type { Route } from 'next';
import Link from 'next/link';
import { CalendarDays, MapPin, UserRound } from 'lucide-react';
import { FavouriteButton } from '@/features/favourites';
import { formatCalendarDate } from '@/shared/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { PublicItinerarySummary } from '../api/public-itineraries.server';
import { pluralDays } from '../model/days';
import { publicItineraryPath } from '../model/paths';
import { namesFor } from '../model/reference-data';

/**
 * ITN-21: public itineraries as cards with their author, countries, cities, start date and length,
 * in the API's order (most recently updated first). Each card opens the read-only page.
 */
export function PublicItineraryList({
  items,
  countryNames,
  cityNames,
}: {
  items: readonly PublicItinerarySummary[];
  countryNames: ReadonlyMap<string, string>;
  cityNames: ReadonlyMap<string, string>;
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it) => (
        <li key={it.id} className="relative">
          {/* BON-02: a sibling of the link (a button inside a link is invalid), over the card's corner. */}
          <FavouriteButton
            type="ITINERARY"
            targetId={it.id}
            name={it.title}
            className="absolute top-3 right-3 z-10"
          />
          <Link
            href={publicItineraryPath(it.id) as Route}
            className="block h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Card className="h-full transition-colors hover:bg-muted/50">
              <CardHeader>
                <CardTitle className="line-clamp-2 text-base">
                  {it.title}
                </CardTitle>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <UserRound aria-hidden="true" className="size-4 shrink-0" />
                  {it.author.name}
                </p>
              </CardHeader>
              <CardContent className="grid gap-1.5 text-sm text-muted-foreground">
                <p className="flex items-start gap-2">
                  <MapPin
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span className="line-clamp-2">
                    {namesFor(it.countries, countryNames).join(', ')}
                    {it.cityIds.length > 0
                      ? ` · ${namesFor(it.cityIds, cityNames).join(', ')}`
                      : ''}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <CalendarDays
                    aria-hidden="true"
                    className="size-4 shrink-0"
                  />
                  <span>
                    {formatCalendarDate(it.startDate)} ·{' '}
                    {pluralDays(it.dayCount)}
                  </span>
                </p>
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
