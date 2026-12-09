import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeft, CalendarPlus, Hotel } from 'lucide-react';
import { toQueryString } from '@/features/hotels';
import {
  cityLabel,
  ItineraryHotelList,
  ItineraryHotelsForm,
  itineraryHotelsHref,
  itineraryHotelsPath,
  myItineraryPath,
  nightsBetween,
  parseHotelsQuery,
} from '@/features/itineraries';
import {
  loadItineraryHotels,
  loadMyItinerary,
  type ItineraryHotels,
} from '@/features/itineraries/server';
import { publicEnv } from '@/shared/config/env';
import { formatCalendarDate } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { FormAlert } from '@/shared/ui/form-alert';
import { PageHeader } from '@/shared/ui/page-header';
import { Pagination } from '@/shared/ui/pagination';
import { SectionSkeleton } from '../../../../_components/section-skeleton';

export async function generateMetadata({
  params,
}: PageProps<'/itineraries/mine/[id]/hotels'>): Promise<Metadata> {
  const { id } = await params;
  const result = await loadMyItinerary(id);
  return {
    title: result.ok ? `Hotels for ${result.data.title}` : 'Hotels',
    robots: { index: false },
  };
}

/**
 * ITN-25: hotels for one city group of the traveller's itinerary, for the group's dates, reusing
 * the hotel search (HTL-11). Rendering (brief section 9): dynamic SSR per request from the URL,
 * behind the /itineraries/mine guard; nothing is cached because results depend on live availability.
 */
export default function ItineraryHotelsPage({
  params,
  searchParams,
}: PageProps<'/itineraries/mine/[id]/hotels'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Suspense fallback={<SectionSkeleton />}>
        <HotelsForItinerary params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HotelsForItinerary({
  params,
  searchParams,
}: PageProps<'/itineraries/mine/[id]/hotels'>) {
  const { id } = await params;
  const itinerary = await loadMyItinerary(id);
  if (!itinerary.ok && itinerary.notFound) notFound();

  const back = (
    <Button asChild variant="ghost" size="sm" className="w-fit">
      <Link href={myItineraryPath(id) as Route}>
        <ArrowLeft aria-hidden="true" />
        Back to the itinerary
      </Link>
    </Button>
  );
  if (!itinerary.ok)
    return (
      <>
        {back}
        <ErrorState
          title="This itinerary could not be loaded"
          message={itinerary.reason}
          action={
            <Button asChild variant="outline">
              <Link href={itineraryHotelsHref(id) as Route}>Try again</Link>
            </Button>
          }
        />
      </>
    );

  const it = itinerary.data;
  const header = (
    <PageHeader
      title="Find hotels"
      description={`For “${it.title}”: pick a city and its dates, then how many guests and rooms.`}
    />
  );
  if (it.cityGroups.length === 0)
    return (
      <>
        {back}
        {header}
        <EmptyState
          icon={CalendarPlus}
          title="Add days to search for hotels"
          description="Hotels are searched for the city and dates of your days. This itinerary has no days yet."
          action={
            <Button asChild>
              <Link href={myItineraryPath(id) as Route}>Plan the days</Link>
            </Button>
          }
        />
      </>
    );

  const { query, errors, raw } = parseHotelsQuery(
    await searchParams,
    it.cityGroups.length,
  );
  const hasErrors = Object.keys(errors).length > 0;
  const result = hasErrors ? null : await loadItineraryHotels(id, query);
  if (result && !result.ok && result.notFound) notFound();

  // The API reports a stay it cannot search (past, over 30 nights) on checkIn/checkOut: the dates
  // come from the group, so that message goes above the form, not next to an input.
  const apiErrors = result && !result.ok ? result.fieldErrors : {};
  const formErrors = {
    ...errors,
    ...(apiErrors.group ? { group: apiErrors.group } : {}),
    ...(apiErrors.guests ? { guests: apiErrors.guests } : {}),
    ...(apiErrors.rooms ? { rooms: apiErrors.rooms } : {}),
  };
  const dateProblem = apiErrors.checkIn ?? apiErrors.checkOut ?? null;
  // A 400 on a field the form does not have (a new API rule, say) still needs a message.
  const placed = ['group', 'guests', 'rooms', 'checkIn', 'checkOut'];
  const otherProblem =
    result &&
    !result.ok &&
    Object.keys(apiErrors).some((k) => !placed.includes(k))
      ? result.reason
      : null;
  const currency = publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY;

  return (
    <>
      {back}
      {header}
      <ItineraryHotelsForm
        action={itineraryHotelsPath(id)}
        groups={it.cityGroups}
        query={query}
        errors={formErrors}
        raw={raw}
      />
      <FormAlert
        message={
          dateProblem
            ? `These dates cannot be searched: ${dateProblem}`
            : otherProblem
        }
      />
      {result &&
      !result.ok &&
      !dateProblem &&
      Object.keys(result.fieldErrors).length === 0 ? (
        <ErrorState
          title="Hotels could not be loaded"
          message={result.reason}
          action={
            <Button asChild variant="outline">
              <Link href={itineraryHotelsHref(id, query) as Route}>
                Try again
              </Link>
            </Button>
          }
        />
      ) : null}
      {result?.ok ? (
        <HotelResults
          data={result.data}
          currency={currency}
          hrefFor={(p) => itineraryHotelsHref(id, { ...query, page: p })}
        />
      ) : null}
    </>
  );
}

function HotelResults({
  data,
  currency,
  hrefFor,
}: {
  data: ItineraryHotels;
  currency: string;
  hrefFor: (page: number) => string;
}) {
  const nights = nightsBetween(data.checkIn, data.checkOut);
  const hotels = data.hotels.items ?? [];
  const stay = new URLSearchParams(
    toQueryString({
      destination: `city:${data.group.cityId}`,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      guests: data.guests,
      rooms: data.rooms,
      minPrice: '',
      maxPrice: '',
      minRating: '',
      sort: 'price',
    }),
  ).toString();

  return (
    <section aria-labelledby="hotel-results" className="grid gap-4">
      <div className="grid gap-1">
        <h2 id="hotel-results" className="text-lg font-semibold">
          {cityLabel(data.group)}: {formatCalendarDate(data.checkIn)} –{' '}
          {formatCalendarDate(data.checkOut)}
        </h2>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {nights} {nights === 1 ? 'night' : 'nights'} · {data.guests}{' '}
          {data.guests === 1 ? 'guest' : 'guests'} · {data.rooms}{' '}
          {data.rooms === 1 ? 'room' : 'rooms'} · {data.hotels.total}{' '}
          {data.hotels.total === 1 ? 'hotel' : 'hotels'} available
        </p>
      </div>
      {hotels.length === 0 ? (
        <EmptyState
          icon={Hotel}
          title="No hotels available for these dates"
          description="No hotel in this city has enough free rooms for the whole stay. Try fewer rooms or guests, or move the days."
        />
      ) : (
        <>
          <ItineraryHotelList
            hotels={hotels}
            nights={nights}
            currency={currency}
            hotelHref={(hotelId) =>
              `/hotels/${encodeURIComponent(hotelId)}?${stay}`
            }
          />
          <Pagination
            page={data.hotels.page}
            totalPages={data.hotels.totalPages}
            hrefFor={hrefFor}
          />
        </>
      )}
    </section>
  );
}
