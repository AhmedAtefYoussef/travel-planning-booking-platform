import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import type { Currency } from '../api/budgets.server';

type CurrencyFormProps = {
  /** The page to reload with `?currency=` (works without JavaScript). */
  action: string;
  currencies: readonly Currency[];
  current: string;
};

/**
 * ITN-18: shows the totals in another supported currency. It only changes this view; the preferred
 * currency itself is saved on the profile page (ACC-09).
 */
export function CurrencyForm({
  action,
  currencies,
  current,
}: CurrencyFormProps) {
  const options = currencies.some((c) => c.code === current)
    ? currencies
    : [{ code: current, name: current, minorUnits: 2 }, ...currencies];
  return (
    <form
      action={action}
      method="get"
      className="flex flex-wrap items-end gap-2"
    >
      <FormField label="Show amounts in" className="w-64">
        {(control) => (
          <select
            {...control}
            name="currency"
            defaultValue={current}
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
      <Button type="submit" variant="outline">
        Update
      </Button>
    </form>
  );
}
