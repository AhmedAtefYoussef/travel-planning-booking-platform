import { ArrowLeft } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BudgetEntries,
  budgetPath,
  dayOptions,
  parseCurrencyParam,
} from '@/features/budgets';
import {
  BudgetSummaryView,
  CurrencyForm,
  loadBudgetEntries,
  loadBudgetSummary,
  loadCurrencies,
} from '@/features/budgets/server';
import { myItineraryPath, parsePageParam } from '@/features/itineraries';
import { loadMyItinerary } from '@/features/itineraries/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Button } from '@/shared/ui/button';
import { Pagination } from '@/shared/ui/pagination';

export async function generateMetadata({
  params,
}: PageProps<'/itineraries/mine/[id]/budget'>): Promise<Metadata> {
  const { id } = await params;
  const result = await loadMyItinerary(id);
  return {
    title: result.ok ? `Budget · ${result.data.title}` : 'Budget',
    robots: { index: false },
  };
}

/**
 * FE-13 budget page (ITN-14, ITN-18): the itinerary's total budget by category, city stay and day,
 * converted to the user's preferred currency or the one picked here, with the date of the exchange
 * rates; below it the budget entries themselves, 10 per page, to add, edit and delete. Rendering (brief section 9): dynamic SSR per request behind the
 * /itineraries/mine guard, since it is private and changes with every entry. Someone else's or an
 * unknown itinerary is "not found" (ACC-11); other failures go to error.tsx with Retry (GEN-16).
 */
export default async function BudgetPage({
  params,
  searchParams,
}: PageProps<'/itineraries/mine/[id]/budget'>) {
  const { id } = await params;
  const [itinerary, currencies, query] = await Promise.all([
    loadMyItinerary(id),
    loadCurrencies(),
    searchParams,
  ]);
  if (!itinerary.ok) {
    if (itinerary.notFound) notFound();
    throw new Error(itinerary.reason);
  }
  const currency = parseCurrencyParam(
    query.currency,
    currencies.map((c) => c.code),
  );
  const page = parsePageParam(query.page);
  const [summary, entries] = await Promise.all([
    loadBudgetSummary(id, currency),
    loadBudgetEntries(id, page),
  ]);
  if (!summary || !entries) notFound();

  const cityNames = new Map(
    itinerary.data.days.flatMap((day) =>
      day.cityName ? [[day.cityId, day.cityName] as const] : [],
    ),
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={myItineraryPath(id) as Route}>
          <ArrowLeft aria-hidden="true" />
          Back to the itinerary
        </Link>
      </Button>
      <PageHeader title="Budget" description={itinerary.data.title} />
      <CurrencyForm
        action={budgetPath(id)}
        currencies={currencies}
        current={summary.currency}
      />
      <BudgetSummaryView summary={summary} cityNames={cityNames} />
      <section aria-labelledby="entries-heading" className="grid gap-4">
        <h2 id="entries-heading" className="text-lg font-semibold">
          Budget entries
        </h2>
        <BudgetEntries
          itineraryId={id}
          entries={entries.items}
          days={dayOptions(itinerary.data.days)}
          currencies={currencies}
          defaultCurrency={summary.currency}
        />
        <Pagination
          page={entries.page}
          totalPages={entries.totalPages}
          hrefFor={(p) => budgetPath(id, currency, p)}
        />
      </section>
    </main>
  );
}
