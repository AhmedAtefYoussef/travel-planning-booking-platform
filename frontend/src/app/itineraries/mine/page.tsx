import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { Map as MapIcon, Plus } from 'lucide-react';
import {
  ItineraryList,
  parsePageParam,
  withPage,
} from '@/features/itineraries';
import {
  loadCountries,
  loadMyItineraries,
} from '@/features/itineraries/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { PageHeader } from '@/shared/ui/page-header';
import { Pagination } from '@/shared/ui/pagination';

export const metadata: Metadata = {
  title: 'My itineraries',
  robots: { index: false },
};

/**
 * ITN-03: the traveller's itineraries, most recently updated first, 10 per page (GEN-05).
 * Rendering (brief section 9): dynamic SSR per request with the visitor's cookies, behind the
 * /itineraries/mine guard (layout.tsx); the data is private, so nothing is cached.
 */
export default async function MyItinerariesPage({
  searchParams,
}: PageProps<'/itineraries/mine'>) {
  const page = parsePageParam((await searchParams).page);
  const [result, countries] = await Promise.all([
    loadMyItineraries(page),
    loadCountries(),
  ]);
  const countryNames = new Map(countries.map((c) => [c.code, c.name]));

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="My itineraries"
        description="Plan trips day by day, then share them or keep them private."
        actions={
          <Button asChild>
            <Link href={ROUTES.newItinerary as Route}>
              <Plus aria-hidden="true" />
              New itinerary
            </Link>
          </Button>
        }
      />
      {!result.ok ? (
        <ErrorState
          title="Your itineraries could not be loaded"
          message={result.reason}
          action={
            <Button asChild variant="outline">
              <Link href={withPage(ROUTES.myItineraries, page) as Route}>
                Try again
              </Link>
            </Button>
          }
        />
      ) : result.data.items.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title={
            page > 1 ? 'No itineraries on this page' : 'No itineraries yet'
          }
          description={
            page > 1
              ? 'This page is past the end of your list.'
              : 'Your trip plans will appear here, most recently updated first.'
          }
          action={
            page > 1 ? (
              <Button asChild variant="outline">
                <Link href={ROUTES.myItineraries as Route}>
                  Go to the first page
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href={ROUTES.newItinerary as Route}>
                  Create your first itinerary
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.data.total}{' '}
            {result.data.total === 1 ? 'itinerary' : 'itineraries'}
          </p>
          <ItineraryList
            items={result.data.items}
            countryNames={countryNames}
          />
          <Pagination
            page={result.data.page}
            totalPages={result.data.totalPages}
            hrefFor={(p) => withPage(ROUTES.myItineraries, p)}
          />
        </>
      )}
    </main>
  );
}
