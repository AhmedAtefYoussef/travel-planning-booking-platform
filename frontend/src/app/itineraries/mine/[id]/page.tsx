import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, MapPin, Wallet } from 'lucide-react';
import { budgetPath } from '@/features/budgets';
import {
  DayPlanner,
  ItineraryActions,
  myItineraryPath,
  namesFor,
  pluralDays,
  VisibilityBadge,
} from '@/features/itineraries';
import {
  loadCitiesFor,
  loadCountries,
  loadCurrencies,
  loadMyItinerary,
} from '@/features/itineraries/server';
import { listCityTimeZones } from '@/shared/api/city-zones.server';
import { formatCalendarDate } from '@/shared/lib/format';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { ErrorState } from '@/shared/ui/error-state';
import { PageHeader } from '@/shared/ui/page-header';

export async function generateMetadata({
  params,
}: PageProps<'/itineraries/mine/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const result = await loadMyItinerary(id);
  return {
    title: result.ok ? result.data.title : 'Itinerary',
    robots: { index: false },
  };
}

/**
 * ITN-03: one of the traveller's own itineraries with all its details: days with derived dates,
 * cities grouped with subtotals (ITN-09), notes and activities, edited in place (FE-11). Rendering
 * (brief section 9): dynamic SSR per request behind the /itineraries/mine guard, with the editor as
 * a Client Component. Someone else's itinerary looks exactly like an
 * unknown one (ACC-11): the not-found page. As with every guarded section, it streams inside the
 * layout's Suspense boundary, so the HTTP status is already 200; the page is noindex either way.
 */
export default async function MyItineraryPage({
  params,
}: PageProps<'/itineraries/mine/[id]'>) {
  const { id } = await params;
  const [result, countries, currencies, cityZones] = await Promise.all([
    loadMyItinerary(id),
    loadCountries(),
    loadCurrencies(),
    // The zone of each day's city names the activity time (GEN-06); without it the hint says "local time".
    listCityTimeZones().catch(() => ({}) as Record<string, string>),
  ]);
  if (!result.ok && result.notFound) notFound();
  const countryNames = new Map(countries.map((c) => [c.code, c.name]));
  const cities = result.ok ? await loadCitiesFor(result.data.countries) : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={ROUTES.myItineraries as Route}>
          <ArrowLeft aria-hidden="true" />
          My itineraries
        </Link>
      </Button>
      {!result.ok ? (
        <ErrorState
          title="This itinerary could not be loaded"
          message={result.reason}
          action={
            <Button asChild variant="outline">
              <Link href={myItineraryPath(id) as Route}>Try again</Link>
            </Button>
          }
        />
      ) : (
        <>
          <PageHeader
            title={result.data.title}
            description={
              result.data.clonedFrom
                ? `Cloned from an itinerary by ${result.data.clonedFrom.authorName}`
                : undefined
            }
            actions={
              <div className="flex flex-col items-start gap-3 sm:items-end">
                <VisibilityBadge visibility={result.data.visibility} />
                <Button asChild variant="outline">
                  <Link href={budgetPath(id) as Route}>
                    <Wallet aria-hidden="true" />
                    Budget
                  </Link>
                </Button>
                <ItineraryActions
                  itinerary={result.data}
                  countries={countries.map(({ code, name }) => ({
                    code,
                    name,
                  }))}
                />
              </div>
            }
          />
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div className="flex items-center gap-2">
              <dt>
                <MapPin
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                />
                <span className="sr-only">Countries</span>
              </dt>
              <dd>
                {namesFor(result.data.countries, countryNames).join(', ')}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt>
                <CalendarDays
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                />
                <span className="sr-only">Dates</span>
              </dt>
              <dd>
                {formatCalendarDate(result.data.startDate)}
                {result.data.endDate &&
                result.data.endDate !== result.data.startDate
                  ? ` – ${formatCalendarDate(result.data.endDate)}`
                  : ''}{' '}
                · {pluralDays(result.data.dayCount)}
              </dd>
            </div>
          </dl>
          {/* Remounts with the server's copy whenever the itinerary changes (key = updatedAt). */}
          <DayPlanner
            key={result.data.updatedAt}
            itinerary={result.data}
            cities={cities?.ok ? cities.data : []}
            citiesError={cities && !cities.ok ? cities.reason : null}
            cityZones={cityZones}
            countryNames={Object.fromEntries(countryNames)}
            countryCurrency={Object.fromEntries(
              countries.map((c) => [c.code, c.currency]),
            )}
            currencies={currencies.ok ? currencies.data : []}
            currenciesError={currencies.ok ? null : currencies.reason}
          />
        </>
      )}
    </main>
  );
}
