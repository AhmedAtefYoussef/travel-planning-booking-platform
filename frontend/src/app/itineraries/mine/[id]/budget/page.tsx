import { ArrowLeft } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { budgetPath, parseCurrencyParam } from '@/features/budgets';
import {
  BudgetSummaryView,
  CurrencyForm,
  loadBudgetSummary,
  loadCurrencies,
} from '@/features/budgets/server';
import { myItineraryPath } from '@/features/itineraries';
import { loadMyItinerary } from '@/features/itineraries/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Button } from '@/shared/ui/button';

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
 * FE-13 budget page (ITN-14 totals, ITN-18 conversion): the itinerary's total budget by category,
 * city stay and day, converted to the user's preferred currency or the one picked here, with the
 * date of the exchange rates. Rendering (brief section 9): dynamic SSR per request behind the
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
  const summary = await loadBudgetSummary(id, currency);
  if (!summary) notFound();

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
    </main>
  );
}
