import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  PlaneLanding,
  PlaneTakeoff,
} from 'lucide-react';
import { detailsHref } from '@/features/flights';
import { listAllAirports } from '@/features/flights/server';
import {
  cityLabel,
  ItineraryFlightList,
  ItineraryFlightsForm,
  itineraryFlightsHref,
  itineraryFlightsPath,
  myItineraryPath,
  parseFlightsQuery,
  type FlightsQuery,
} from '@/features/itineraries';
import {
  loadItineraryFlights,
  loadMyItinerary,
  type ItineraryFlights,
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
}: PageProps<'/itineraries/mine/[id]/flights'>): Promise<Metadata> {
  const { id } = await params;
  const result = await loadMyItinerary(id);
  return {
    title: result.ok ? `Flights for ${result.data.title}` : 'Flights',
    robots: { index: false },
  };
}

/**
 * ITN-26: one-way or round-trip flights from a chosen airport to the city of the itinerary's first
 * day, dates defaulting to its first and last day, reusing the flight search (FLT-11, FLT-12).
 * Rendering (brief section 9): dynamic SSR per request from the URL, behind the /itineraries/mine
 * guard; nothing is cached because seats and prices change.
 */
export default function ItineraryFlightsPage({
  params,
  searchParams,
}: PageProps<'/itineraries/mine/[id]/flights'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Suspense fallback={<SectionSkeleton />}>
        <FlightsForItinerary params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function FlightsForItinerary({
  params,
  searchParams,
}: PageProps<'/itineraries/mine/[id]/flights'>) {
  const { id } = await params;
  const [itinerary, airports] = await Promise.all([
    loadMyItinerary(id),
    // Departure airports and local flight times need the list: a failure is shown, never an empty
    // picker with times silently in UTC (GEN-06).
    listAllAirports().then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const }),
    ),
  ]);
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
              <Link href={itineraryFlightsHref(id) as Route}>Try again</Link>
            </Button>
          }
        />
      </>
    );

  const it = itinerary.data;
  const days = [...it.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const first = days[0];
  const last = days.at(-1);
  const header = (
    <PageHeader
      title="Find flights"
      description={
        first
          ? `For “${it.title}”: to ${cityLabel(first)}, where day 1 starts.`
          : `For “${it.title}”.`
      }
    />
  );
  if (!first || !last)
    return (
      <>
        {back}
        {header}
        <EmptyState
          icon={CalendarPlus}
          title="Add days to search for flights"
          description="Flights go to the city of your first day, on its date. This itinerary has no days yet."
          action={
            <Button asChild>
              <Link href={myItineraryPath(id) as Route}>Plan the days</Link>
            </Button>
          }
        />
      </>
    );

  const { query, errors, raw } = parseFlightsQuery(await searchParams);
  if (!airports.ok)
    return (
      <>
        {back}
        {header}
        <ErrorState
          title="The airport list could not be loaded"
          message="Departure airports and local flight times need it. Please try again in a moment."
          action={
            <Button asChild variant="outline">
              <Link href={itineraryFlightsHref(id, query) as Route}>
                Try again
              </Link>
            </Button>
          }
        />
      </>
    );
  const canSearch =
    query.origin !== undefined && Object.keys(errors).length === 0;
  const result = canSearch
    ? await loadItineraryFlights(id, { ...query, origin: query.origin! })
    : null;
  if (result && !result.ok && result.notFound) notFound();

  const apiErrors = result && !result.ok ? result.fieldErrors : {};
  const fields = [
    'origin',
    'tripType',
    'departureDate',
    'returnDate',
    'adults',
    'children',
    'infants',
    'cabinClass',
  ] as const;
  const formErrors = { ...errors };
  for (const f of fields) if (apiErrors[f]) formErrors[f] = apiErrors[f];
  const otherProblem =
    result &&
    !result.ok &&
    Object.keys(apiErrors).some(
      (k) => !(fields as readonly string[]).includes(k),
    )
      ? result.reason
      : null;

  const zones = new Map(airports.data.map((a) => [a.iataCode, a.timeZone]));
  const party = {
    adults: query.adults,
    children: query.children,
    infants: query.infants,
  };
  const passengers = party.adults + party.children + party.infants;
  const currency = publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY;

  return (
    <>
      {back}
      {header}
      <ItineraryFlightsForm
        action={itineraryFlightsPath(id)}
        airports={airports.data}
        defaults={{ departureDate: first.date, returnDate: last.date }}
        query={query}
        errors={formErrors}
        raw={raw}
      />
      <FormAlert message={otherProblem} />
      {!query.origin && !errors.origin ? (
        <EmptyState
          icon={PlaneTakeoff}
          title="Where do you fly from?"
          description={`Choose your departure airport to see flights to ${cityLabel(first)}.`}
        />
      ) : null}
      {result && !result.ok && Object.keys(apiErrors).length === 0 ? (
        <ErrorState
          title="Flights could not be loaded"
          message={result.reason}
          action={
            <Button asChild variant="outline">
              <Link href={itineraryFlightsHref(id, query) as Route}>
                Try again
              </Link>
            </Button>
          }
        />
      ) : null}
      {result?.ok ? (
        <FlightResults
          data={result.data}
          query={query}
          zones={zones}
          currency={currency}
          passengers={passengers}
          flightHref={(flightId) => detailsHref(flightId, party)}
          hrefFor={(page) => itineraryFlightsHref(id, page)}
        />
      ) : null}
    </>
  );
}

function FlightResults({
  data,
  query,
  zones,
  currency,
  passengers,
  flightHref,
  hrefFor,
}: {
  data: ItineraryFlights;
  query: FlightsQuery;
  zones: ReadonlyMap<string, string>;
  currency: string;
  passengers: number;
  flightHref: (flightId: string) => string;
  hrefFor: (q: Partial<FlightsQuery>) => string;
}) {
  const to = data.destinationAirports.join(', ');
  const legs = [
    {
      key: 'outbound',
      icon: PlaneTakeoff,
      title: `${data.origin} → ${to} · ${formatCalendarDate(data.departureDate)}`,
      page: data.outbound,
      hrefFor: (p: number) => hrefFor({ ...query, page: p }),
    },
    ...(data.return && data.returnDate
      ? [
          {
            key: 'return',
            icon: PlaneLanding,
            title: `${to} → ${data.origin} · ${formatCalendarDate(data.returnDate)}`,
            page: data.return,
            hrefFor: (p: number) => hrefFor({ ...query, returnPage: p }),
          },
        ]
      : []),
  ];

  return (
    <div className="grid gap-8">
      {legs.map((leg) => {
        const items = leg.page.items ?? [];
        return (
          <section
            key={leg.key}
            aria-labelledby={`${leg.key}-heading`}
            className="grid gap-3"
          >
            <div className="grid gap-1">
              <h2
                id={`${leg.key}-heading`}
                className="flex items-center gap-2 text-lg font-semibold"
              >
                <leg.icon
                  aria-hidden="true"
                  className="size-5 text-muted-foreground"
                />
                {leg.key === 'outbound' ? 'Outbound' : 'Return'}
              </h2>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {leg.title} · {leg.page.total}{' '}
                {leg.page.total === 1 ? 'flight' : 'flights'}
              </p>
            </div>
            {items.length === 0 ? (
              <EmptyState
                icon={leg.icon}
                title={`No ${leg.key} flights on this date`}
                description="Try another date, cabin or departure airport."
              />
            ) : (
              <>
                <ItineraryFlightList
                  flights={items}
                  zones={zones}
                  currency={currency}
                  passengers={passengers}
                  flightHref={flightHref}
                />
                <Pagination
                  page={leg.page.page}
                  totalPages={leg.page.totalPages}
                  hrefFor={leg.hrefFor}
                />
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
