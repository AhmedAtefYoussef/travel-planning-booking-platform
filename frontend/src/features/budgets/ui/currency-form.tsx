import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { NativeSelect } from '@/shared/ui/native-select';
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
          <NativeSelect {...control} name="currency" defaultValue={current}>
            {options.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.code} · {currency.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <Button type="submit" variant="outline">
        Update
      </Button>
    </form>
  );
}
