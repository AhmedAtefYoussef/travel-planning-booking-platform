import 'server-only';
import {
  CalendarDays,
  Heart,
  Hotel,
  MapPin,
  Star,
  UserRound,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { cn } from '@/shared/lib/utils';
import { formatCalendarDate } from '@/shared/lib/format';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Pagination } from '@/shared/ui/pagination';
import { ROUTES } from '@/shared/config/routes';
import { loadFavourites } from '../api/favourites.server';
import {
  hotelPath,
  listHref,
  parseListParams,
  TABS,
  TAB_LABELS,
  type FavouriteItem,
} from '../model/favourites';
import { RemoveFavourite } from './remove-favourite';

type RawQuery = Record<string, string | string[] | undefined>;

const titleCase = (slug: string) =>
  slug.replace(/[-_]/g, ' ').replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/**
 * The favourites page body (BON-02): Hotels / Itineraries tabs, 10 per page (GEN-05), newest saved
 * first, an empty state per tab. Dynamic SSR: private and per user, rendered inside <Suspense>.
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
      <nav aria-label="Favourite kinds" className="flex gap-1">
        {TABS.map((tab) => (
          <Link
            key={tab}
            href={listHref({ tab, page: 1 }) as Route}
            aria-current={tab === params.tab ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              tab === params.tab
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {TAB_LABELS[tab]}
          </Link>
        ))}
      </nav>

      {!result.ok ? (
        <ErrorState
          title="Your favourites could not be loaded"
          message="Something went wrong. Please reload the page."
        />
      ) : result.data.items.length === 0 ? (
        params.tab === 'hotels' ? (
          <EmptyState
            icon={Heart}
            title="No favourite hotels yet"
            description="Tap the heart on a hotel to keep it here."
            action={
              <Link href={ROUTES.hotels as Route} className={buttonVariants()}>
                Search hotels
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={Heart}
            title="No favourite itineraries yet"
            description="Tap the heart on a public itinerary to keep it here."
            action={
              <Link
                href={ROUTES.itineraries as Route}
                className={buttonVariants()}
              >
                Browse itineraries
              </Link>
            }
          />
        )
      ) : (
        <>
          <ul
            className="grid gap-3"
            aria-label={`Favourite ${TAB_LABELS[params.tab].toLowerCase()}`}
          >
            {result.data.items.map((item) => (
              <li key={`${item.type}-${item.targetId}`}>
                <FavouriteRow item={item} />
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

function FavouriteRow({ item }: { item: FavouriteItem }) {
  if (item.hotel) {
    const h = item.hotel;
    return (
      <article
        aria-label={h.name}
        className="flex items-center gap-4 rounded-xl border bg-card p-3 text-card-foreground"
      >
        {h.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- served by the API through the /uploads rewrite
          <img
            src={h.photo}
            alt={`Photo of ${h.name}`}
            loading="lazy"
            className="size-20 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
          >
            <Hotel className="size-6" />
          </div>
        )}
        <div className="grid min-w-0 flex-1 gap-1">
          <Link
            href={hotelPath(h.id) as Route}
            className="truncate font-semibold hover:underline"
          >
            {h.name}
          </Link>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            {h.starClass ? (
              <span role="img" aria-label={`${h.starClass}-star hotel`}>
                {'★'.repeat(h.starClass)}
              </span>
            ) : null}
            <span className="flex items-center gap-1">
              <Star aria-hidden="true" className="size-3.5" />
              {h.ratingCount === 0
                ? 'No reviews yet'
                : `${h.ratingAvg.toFixed(1)} / 5`}
            </span>
            <span className="flex items-center gap-1">
              <MapPin aria-hidden="true" className="size-3.5" />
              {titleCase(h.cityId)}, {h.countryCode}
            </span>
          </p>
        </div>
        <RemoveFavourite type="HOTEL" targetId={h.id} name={h.name} />
      </article>
    );
  }
  if (item.itinerary) {
    const it = item.itinerary;
    return (
      <article
        aria-label={it.title}
        className="flex items-center gap-4 rounded-xl border bg-card p-3 text-card-foreground"
      >
        <div className="grid min-w-0 flex-1 gap-1">
          <Link
            href={`${ROUTES.itineraries}/${encodeURIComponent(it.id)}` as Route}
            className="truncate font-semibold hover:underline"
          >
            {it.title}
          </Link>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <UserRound aria-hidden="true" className="size-3.5" />
              {it.author.name}
            </span>
            <span className="flex items-center gap-1">
              <MapPin aria-hidden="true" className="size-3.5" />
              {it.countries.join(', ')}
            </span>
            <span className="flex items-center gap-1">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              {formatCalendarDate(it.startDate)} · {it.days}{' '}
              {it.days === 1 ? 'day' : 'days'}
            </span>
          </p>
        </div>
        <RemoveFavourite type="ITINERARY" targetId={it.id} name={it.title} />
      </article>
    );
  }
  return null;
}
