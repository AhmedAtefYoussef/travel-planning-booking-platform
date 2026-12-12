import 'server-only';
import {
  CalendarDays,
  Heart,
  Hotel,
  Map as MapIcon,
  MapPin,
  Star,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { formatCalendarDate } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Badge } from '@/shared/ui/badge';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Pagination } from '@/shared/ui/pagination';
import { loadFavourites } from '../api/favourites.server';
import {
  EMPTY_TEXT,
  FILTERS,
  FILTER_LABELS,
  favouriteHref,
  favouriteName,
  listHref,
  parseListParams,
  type Favourite,
} from '../model/favourites';
import { RemoveFavourite } from './remove-favourite';

type RawQuery = Record<string, string | string[] | undefined>;

/**
 * Favourites page body (BON-02): All / Hotels / Itineraries tabs, 10 per page (GEN-05), each item
 * with its current details and a Remove button. Dynamic SSR: private and per user; the page renders
 * it inside <Suspense>.
 */
export async function FavouritesView({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  await connection();
  const params = parseListParams(await searchParams);
  const result = await loadFavourites(params, listHref(params));

  return (
    <div className="grid gap-4">
      <nav aria-label="Filter favourites" className="flex flex-wrap gap-1">
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            href={listHref({ filter, page: 1 }) as Route}
            aria-current={filter === params.filter ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              filter === params.filter
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {FILTER_LABELS[filter]}
          </Link>
        ))}
      </nav>

      {!result.ok ? (
        <ErrorState
          title="Favourites could not be loaded"
          message="Something went wrong. Please reload the page."
        />
      ) : result.data.items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title={EMPTY_TEXT[params.filter].title}
          description={EMPTY_TEXT[params.filter].description}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.data.total} saved{' '}
            {result.data.total === 1 ? 'item' : 'items'}
          </p>
          <ul className="grid gap-3" aria-label="Favourites">
            {result.data.items.map((favourite) => (
              <li key={favourite.id}>
                <FavouriteCard favourite={favourite} />
              </li>
            ))}
          </ul>
          <Pagination
            page={result.data.page}
            totalPages={result.data.totalPages}
            hrefFor={(page) => listHref({ ...params, page })}
          />
        </>
      )}
    </div>
  );
}

function FavouriteCard({ favourite }: { favourite: Favourite }) {
  const name = favourite.available
    ? favouriteName(favourite)
    : favourite.type === 'HOTEL'
      ? 'A saved hotel'
      : 'A saved itinerary';
  const Icon = favourite.type === 'HOTEL' ? Hotel : MapIcon;
  return (
    <article
      aria-label={name}
      className={cn(
        'grid gap-4 rounded-xl border bg-card p-4 text-card-foreground sm:grid-cols-[8rem_1fr_auto] sm:items-center',
        !favourite.available && 'bg-muted/40',
      )}
    >
      {favourite.hotel?.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API through the /uploads rewrite
        <img
          src={favourite.hotel.photo}
          alt=""
          loading="lazy"
          className="aspect-4/3 w-full rounded-lg object-cover sm:w-32"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex aspect-4/3 w-full items-center justify-center rounded-lg bg-muted text-muted-foreground sm:w-32"
        >
          <Icon className="size-7" />
        </div>
      )}

      <div className="grid content-start gap-1.5">
        <Badge variant="secondary" className="w-fit">
          {favourite.type === 'HOTEL' ? 'Hotel' : 'Itinerary'}
        </Badge>
        {favourite.available ? (
          <h2 className="text-base font-semibold">
            <Link
              href={favouriteHref(favourite) as Route}
              className="underline-offset-4 hover:underline"
            >
              {name}
            </Link>
          </h2>
        ) : (
          <>
            <h2 className="text-base font-semibold text-muted-foreground">
              {name}
            </h2>
            <p className="text-sm text-muted-foreground">
              No longer available.{' '}
              {favourite.type === 'HOTEL'
                ? 'The hotel is not taking guests on the platform right now.'
                : 'Its author made it private or it was removed.'}
            </p>
          </>
        )}
        {favourite.hotel ? <HotelFacts hotel={favourite.hotel} /> : null}
        {favourite.itinerary ? (
          <ItineraryFacts itinerary={favourite.itinerary} />
        ) : null}
      </div>

      <div className="flex sm:justify-end">
        <RemoveFavourite
          type={favourite.type}
          id={favourite.targetId}
          name={name}
        />
      </div>
    </article>
  );
}

function HotelFacts({ hotel }: { hotel: NonNullable<Favourite['hotel']> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="flex items-center gap-1">
        <MapPin aria-hidden="true" className="size-3.5" />
        {hotel.cityName
          ? `${hotel.cityName}, ${hotel.countryCode}`
          : hotel.countryCode}
      </span>
      {hotel.starClass ? (
        <span role="img" aria-label={`${hotel.starClass}-star hotel`}>
          {'★'.repeat(hotel.starClass)}
        </span>
      ) : null}
      <span className="flex items-center gap-1">
        <Star aria-hidden="true" className="size-3.5" />
        {hotel.averageRating === null
          ? 'No reviews yet'
          : `${hotel.averageRating.toFixed(1)} / 5`}
      </span>
    </div>
  );
}

function ItineraryFacts({
  itinerary,
}: {
  itinerary: NonNullable<Favourite['itinerary']>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="flex items-center gap-1">
        <CalendarDays aria-hidden="true" className="size-3.5" />
        {formatCalendarDate(itinerary.startDate)} · {itinerary.days}{' '}
        {itinerary.days === 1 ? 'day' : 'days'}
      </span>
      {itinerary.countries.length ? (
        <span className="flex items-center gap-1">
          <MapPin aria-hidden="true" className="size-3.5" />
          {itinerary.countries.join(', ')}
        </span>
      ) : null}
    </div>
  );
}
