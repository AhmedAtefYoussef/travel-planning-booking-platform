'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth';
import { describeApiError } from '@/shared/api/describe-error';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { fetchPublicBudget } from '../api/public-budget-api';
import type { BudgetSummary, Currency } from '../api/budgets.server';
import { BudgetSummaryView } from './budget-summary';

type PublicBudgetProps = {
  itineraryId: string;
  /** The cached server copy, in the platform currency (the same HTML for every visitor). */
  initial: BudgetSummary;
  currencies: readonly Currency[];
  /** City names by id, from the itinerary's days. */
  cityNames: Readonly<Record<string, string>>;
};

/**
 * ITN-18 / ITN-21: the budget of a public itinerary, converted with the date of the exchange rates.
 * The cached page shows the platform currency; a signed-in visitor sees it converted to their
 * preferred currency (ACC-09) as soon as it is loaded, and anyone can pick another currency. The
 * unconverted per-currency totals are never shown here.
 */
export function PublicBudget({
  itineraryId,
  initial,
  currencies,
  cityNames,
}: PublicBudgetProps) {
  const { state } = useAuth();
  const [summary, setSummary] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const latest = useRef(0);
  const appliedPreferred = useRef(false);

  const show = useCallback(
    async (currency: string) => {
      const request = ++latest.current;
      setLoading(true);
      setFailure(null);
      try {
        const next = await fetchPublicBudget(itineraryId, currency);
        if (request === latest.current) setSummary(next);
      } catch (error) {
        if (request === latest.current)
          setFailure(describeApiError(error).message);
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [itineraryId],
  );

  const preferred =
    state.status === 'authenticated' ? state.user.preferredCurrency : undefined;
  useEffect(() => {
    if (!preferred || appliedPreferred.current) return;
    appliedPreferred.current = true;
    // Syncs with the session loaded after hydration (the page itself is cached without cookies).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (preferred !== initial.currency) void show(preferred);
  }, [preferred, initial.currency, show]);

  const options = currencies.some((c) => c.code === summary.currency)
    ? currencies
    : [
        { code: summary.currency, name: summary.currency, minorUnits: 2 },
        ...currencies,
      ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Show amounts in" className="w-64">
          {(control) => (
            <select
              {...control}
              value={summary.currency}
              disabled={loading}
              onChange={(event) => void show(event.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {options.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} · {currency.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
        {loading ? <Spinner label="Converting the budget" /> : null}
      </div>
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      ) : null}
      <div aria-busy={loading}>
        <BudgetSummaryView
          summary={summary}
          cityNames={new Map(Object.entries(cityNames))}
        />
      </div>
    </div>
  );
}
