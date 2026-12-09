import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Compass } from 'lucide-react';
import {
  hasFilters,
  parsePublicSearch,
  PublicItineraryList,
  publicSearchHref,
  PublicSearchForm,
} from '@/features/itineraries';
import {
  loadAllCities,
  loadCountries,
  searchPublicItineraries,
} from '@/features/itineraries/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { PageHeader } from '@/shared/ui/page-header';
import { Pagination } from '@/shared/ui/pagination';
import { SectionSkeleton } from '../_components/section-skeleton';

export const metadata: Metadata = {
  title: 'Public itineraries',
  description:
    'Browse day-by-day travel itineraries shared by other travellers, and clone one to plan your own trip.',
};

/**
 * ITN-21: search public itineraries by keyword, country, city and length. Rendering (brief
 * section 9): the header is prerendered; the results are dynamic SSR from the URL's search params,
 * so a newly published itinerary appears at once. Open to guests.
 */
export default function PublicItinerariesPage({
  searchParams,
}: PageProps<'/itineraries'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Public itineraries"
        description="Trips other travellers have shared, day by day. Open one to read it, or clone it to make it your own."
      />
      <Suspense fallback={<SectionSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Results({
  searchParams,
}: {
  searchParams: PageProps<'/itineraries'>['searchParams'];
}) {
  const { search, errors, raw } = parsePublicSearch(await searchParams);
  const [result, countries, cities] = await Promise.all([
    searchPublicItineraries(search),
    loadCountries(),
    // Without the city list the filter and the cards show city ids (not cached, retried next visit).
    loadAllCities().catch(() => []),
  ]);
  const countryNames = new Map(countries.map((c) => [c.code, c.name]));
  const cityNames = new Map(cities.map((c) => [c.cityId, c.name]));
  const fieldErrors = result.ok ? errors : { ...errors, ...result.fieldErrors };
  const filtered = hasFilters(search);

  return (
    <>
      <PublicSearchForm
        search={search}
        errors={fieldErrors}
        raw={raw}
        countries={countries}
        cities={cities}
      />
      {!result.ok ? (
        Object.keys(result.fieldErrors).length > 0 ? null : (
          <ErrorState
            title="Itineraries could not be loaded"
            message={result.reason}
            action={
              <Button asChild variant="outline">
                <Link href={publicSearchHref(search, search.page) as Route}>
                  Try again
                </Link>
              </Button>
            }
          />
        )
      ) : result.data.items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={
            filtered
              ? 'No public itineraries match your search'
              : search.page > 1
                ? 'No itineraries on this page'
                : 'No public itineraries yet'
          }
          description={
            filtered
              ? 'Try another keyword, a different country or city, or a wider range of days.'
              : 'When travellers make their itineraries public, they appear here.'
          }
          action={
            filtered || search.page > 1 ? (
              <Button asChild variant="outline">
                <Link href={ROUTES.itineraries as Route}>
                  {filtered ? 'Clear filters' : 'Go to the first page'}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {result.data.total}{' '}
            {result.data.total === 1 ? 'itinerary' : 'itineraries'}
            {filtered ? ' match your search' : ''}
          </p>
          <PublicItineraryList
            items={result.data.items}
            countryNames={countryNames}
            cityNames={cityNames}
          />
          <Pagination
            page={result.data.page}
            totalPages={result.data.totalPages}
            hrefFor={(p) => publicSearchHref(search, p)}
          />
        </>
      )}
    </>
  );
}
