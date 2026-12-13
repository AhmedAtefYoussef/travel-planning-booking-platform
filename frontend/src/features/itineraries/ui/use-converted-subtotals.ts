'use client';

import { useEffect, useState } from 'react';
import { getBudgetSummary } from '../api/group-totals-api';
import type { Itinerary } from '../model/days';
import {
  convertedSubtotals,
  type ConvertedSubtotal,
} from '../model/group-totals';

type Loaded = { signature: string; byGroup: Map<string, ConvertedSubtotal> };

/**
 * ITN-18: the city groups' subtotals in the user's preferred currency, from the budget summary. It asks
 * again whenever the groups or their subtotals change (every edit returns a new itinerary). Until the
 * answer for the current subtotals has arrived, and when the budget cannot be loaded (for example no
 * exchange rate was ever cached, 503), it returns null and the page keeps the per-currency amounts.
 */
export function useConvertedSubtotals(
  plan: Pick<Itinerary, 'id' | 'cityGroups'>,
): Map<string, ConvertedSubtotal> | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const signature = JSON.stringify(
    plan.cityGroups.map((g) => [g.fromDay, g.toDay, g.subtotals]),
  );
  const hasCosts = plan.cityGroups.some((g) => g.subtotals.length > 0);

  useEffect(() => {
    if (!hasCosts) return;
    let current = true;
    getBudgetSummary(plan.id)
      .then((summary) => {
        if (current)
          setLoaded({ signature, byGroup: convertedSubtotals(summary) });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [plan.id, signature, hasCosts]);

  return loaded?.signature === signature ? loaded.byGroup : null;
}
