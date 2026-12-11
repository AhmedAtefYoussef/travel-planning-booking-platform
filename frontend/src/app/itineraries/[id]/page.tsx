import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { cacheLife, cacheTag } from 'next/cache';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeft, CalendarDays, Copy, MapPin, UserRound } from 'lucide-react';
import { PublicBudget } from '@/features/budgets';
import {
  getPublicBudgetSummary,
  loadPublicCurrencies,
} from '@/features/budgets/server';
import {
  CloneButton,
  ItineraryDaysView,
  namesFor,
  pluralDays,
  publicItineraryPath,
} from '@/features/itineraries';
import {
  getPublicItinerary,
  loadPublicCountries,
  PUBLIC_CACHE_LIFE,
  publicItineraryTag,
} from '@/features/itineraries/server';
import { FavouriteButton } from '@/features/favourites';
import { ReportAction } from '@/features/moderation';
import { formatCalendarDate } from '@/shared/lib/format';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';
import { SectionSkeleton } from '../../_components/section-skeleton';

export async function generateMetadata({
  params,
}: PageProps<'/itineraries/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const result = await getPublicItinerary(id);
  if (!result.found)
    return { title: 'Itinerary not found', robots: { index: false } };
  const { title, author, dayCount } = result.data;
  const description = `${pluralDays(dayCount)} itinerary by ${author.name}: cities, day-by-day activities and budget.`;
  // Relative: the root layout's metadataBase (SITE_URL) makes both absolute.
  const url = publicItineraryPath(id);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, type: 'article', url },
  };
}

/**
 * ITN-21: a public itinerary, read-only, with its author, days, activities and budget, and a button
 * to clone it. Rendering (brief section 9): ISR. The static shell is prerendered; the body is a
 * cached component without cookies, tagged per itinerary, so every visitor gets the same cached
 * HTML. The owner's changes expire it at once (refreshPublicItinerary); otherwise it is rebuilt
 * within a minute (PUBLIC_CACHE_LIFE). Only the clone button is a Client Component.
 */
export default function PublicItineraryPage({
  params,
}: PageProps<'/itineraries/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={ROUTES.itineraries as Route}>
          <ArrowLeft aria-hidden="true" />
          Public itineraries
        </Link>
      </Button>
      <Suspense fallback={<SectionSkeleton />}>
        <PublicItinerary params={params} />
      </Suspense>
    </main>
  );
}

async function PublicItinerary({
  params,
}: {
  params: PageProps<'/itineraries/[id]'>['params'];
}) {
  const { id } = await params;
  // Same cached call as the body, so this costs nothing extra.
  if (!(await getPublicItinerary(id)).found) notFound();
  return <PublicItineraryBody id={id} />;
}

/** The cached HTML of a public itinerary: no cookies, same for every visitor. */
async function PublicItineraryBody({ id }: { id: string }) {
  'use cache';
  cacheTag(publicItineraryTag(id));
  cacheLife(PUBLIC_CACHE_LIFE);

  const result = await getPublicItinerary(id);
  if (!result.found) return null;
  const it = result.data;
  // Without the country list, the codes are shown; the next rebuild (within a minute) retries.
  const countries = await loadPublicCountries().catch(() => []);
  const countryNames = new Map(countries.map((c) => [c.code, c.name]));
  // ITN-18: the budget is shown converted to one currency with its rate date, never as the raw
  // per-currency totals. A failure (e.g. no exchange rate yet) hides only this section; the next
  // rebuild (within a minute) retries.
  const [budget, currencies] = await Promise.all([
    getPublicBudgetSummary(id).catch(() => null),
    loadPublicCurrencies().catch(() => []),
  ]);
  const cityNames = Object.fromEntries(
    it.days.flatMap((day) =>
      day.cityName ? [[day.cityId, day.cityName] as const] : [],
    ),
  );

  return (
    <>
      <PageHeader
        title={it.title}
        description={
          it.clonedFrom
            ? `Based on an itinerary by ${it.clonedFrom.authorName}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FavouriteButton
              type="ITINERARY"
              targetId={it.id}
              name={it.title}
              variant="labelled"
            />
            <CloneButton itineraryId={it.id} ownerId={it.ownerId} />
          </div>
        }
      />
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Fact icon={UserRound} label="Author">
          {it.author.name}
        </Fact>
        <Fact icon={MapPin} label="Countries">
          {namesFor(it.countries, countryNames).join(', ')}
        </Fact>
        <Fact icon={CalendarDays} label="Dates">
          {formatCalendarDate(it.startDate)}
          {it.endDate && it.endDate !== it.startDate
            ? ` – ${formatCalendarDate(it.endDate)}`
            : ''}{' '}
          · {pluralDays(it.dayCount)}
        </Fact>
      </dl>
      <div className="flex justify-end">
        <ReportAction
          targetType="ITINERARY"
          targetId={it.id}
          authorId={it.ownerId}
          itemName={`itinerary "${it.title}"`}
        />
      </div>
      <ItineraryDaysView
        itinerary={it}
        emptyAction={
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Copy aria-hidden="true" className="size-4" />
            Clone it to start adding days of your own.
          </p>
        }
      />
      <section aria-labelledby="budget-heading" className="grid gap-4">
        <h2 id="budget-heading" className="text-xl font-semibold">
          Budget
        </h2>
        {budget ? (
          <PublicBudget
            itineraryId={it.id}
            initial={budget}
            currencies={currencies}
            cityNames={cityNames}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            The budget is not available right now. Please try again in a minute.
          </p>
        )}
      </section>
    </>
  );
}

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <dt>
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
        <span className="sr-only">{label}</span>
      </dt>
      <dd>{children}</dd>
    </div>
  );
}
