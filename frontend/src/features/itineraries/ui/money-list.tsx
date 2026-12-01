import { formatMoney } from '@/shared/lib/format';
import type { MoneyAmount } from '../model/days';

/**
 * Amounts per currency, never converted (conversion is the budget summary's job, FE-13). Shows
 * `empty` when there is nothing to add up.
 */
export function MoneyList({
  amounts,
  empty = 'No costs yet',
}: {
  amounts: readonly MoneyAmount[];
  empty?: string;
}) {
  if (amounts.length === 0)
    return <span className="text-muted-foreground">{empty}</span>;
  return (
    <span>
      {amounts.map((a) => formatMoney(a.amountMinor, a.currency)).join(' + ')}
    </span>
  );
}
