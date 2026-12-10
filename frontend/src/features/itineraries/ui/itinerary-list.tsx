import type { Route } from 'next';
import Link from 'next/link';
import { CalendarDays, MapPin } from 'lucide-react';
import { formatCalendarDate } from '@/shared/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { ItinerarySummary } from '../api/itineraries.server';
import { pluralDays } from '../model/days';
import { namesFor } from '../model/reference-data';
import { myItineraryPath } from '../model/paths';
import { VisibilityBadge } from './visibility-badge';

/**
 * ITN-03: the traveller's itineraries as cards (title, countries, start date, days, visibility), in
 * the order the API returns them (most recently updated first). Each card opens the itinerary.
 */
export function ItineraryList({
  items,
  countryNames,
}: {
  items: readonly ItinerarySummary[];
  countryNames: ReadonlyMap<string, string>;
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it) => (
        <li key={it.id}>
          <Link
            href={myItineraryPath(it.id) as Route}
            className="block h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Card className="h-full transition-colors hover:bg-muted/50">
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <CardTitle className="line-clamp-2 text-base wrap-anywhere">
                  {it.title}
                </CardTitle>
                <VisibilityBadge visibility={it.visibility} />
              </CardHeader>
              <CardContent className="grid gap-1.5 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <MapPin aria-hidden="true" className="size-4 shrink-0" />
                  <span className="line-clamp-1">
                    {namesFor(it.countries, countryNames).join(', ')}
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
                {it.clonedFrom ? (
                  <p className="text-xs">
                    Cloned from {it.clonedFrom.authorName}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
