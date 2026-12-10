import { Map as MapIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { Card } from '@/shared/ui/card';
import type { Post } from '../api/posts.server';
import { itineraryMeta } from '../model/format';
import { itineraryPath } from '../model/paths';

/**
 * BLG-13: the itinerary an author attached to a post, as a card linking to its public page (ITN-21).
 * The API sends it only while the itinerary is public and not hidden, so a missing card means nothing
 * is shown. It lives in the cached post HTML (ISR), so it holds no visitor data.
 */
export function AttachedItineraryCard({
  itinerary,
}: {
  itinerary: NonNullable<Post['itinerary']>;
}) {
  return (
    <Card className="text-base">
      <section
        aria-labelledby="attached-itinerary-heading"
        className="px-5 py-1"
      >
        <p
          id="attached-itinerary-heading"
          className="flex items-center gap-1.5 text-sm text-muted-foreground"
        >
          <MapIcon aria-hidden="true" className="size-4" />
          Itinerary from this trip
        </p>
        <p className="mt-1 text-lg leading-snug font-semibold">
          <Link
            href={itineraryPath(itinerary.id) as Route}
            className="rounded-sm hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {itinerary.title}
          </Link>
        </p>
        <p className="text-sm text-muted-foreground">
          {itineraryMeta(itinerary.dayCount, itinerary.countries)}
        </p>
      </section>
    </Card>
  );
}
