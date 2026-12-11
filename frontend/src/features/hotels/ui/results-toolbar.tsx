'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  HOTEL_SORTS,
  RATING_OPTIONS,
  SORT_LABELS,
  toQueryString,
  validate,
  type FieldErrors,
  type HotelSort,
  type SearchFormValues,
} from '../model/search-params';
import { NativeSelect } from '@/shared/ui/native-select';

type ResultsToolbarProps = {
  values: SearchFormValues;
  currency: string;
  /** The API's own refinement errors (e.g. min above max), shown on the matching input. */
  errors?: FieldErrors;
};

/**
 * HTL-12 refinements without re-filling the form (GEN-15), the same as the flight toolbar: the sort
 * and the minimum rating apply at once, the price range per night applies with one button. All of
 * them go into the URL and restart at page 1.
 */
export function ResultsToolbar({
  values,
  currency,
  errors = {},
}: ResultsToolbarProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [minPrice, setMinPrice] = useState(values.minPrice);
  const [maxPrice, setMaxPrice] = useState(values.maxPrice);
  const [local, setLocal] = useState<FieldErrors>({});
  const shown = { ...errors, ...local };

  const go = (next: SearchFormValues) =>
    startTransition(() =>
      router.push(`${ROUTES.hotels}?${toQueryString(next)}` as Route),
    );

  const applyPrice = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      ...values,
      minPrice: minPrice.trim(),
      maxPrice: maxPrice.trim(),
    };
    const problems = validate(next);
    const priceProblems = {
      minPrice: problems.minPrice,
      maxPrice: problems.maxPrice,
    };
    setLocal(priceProblems);
    if (!priceProblems.minPrice && !priceProblems.maxPrice) go(next);
  };

  const clear = () => {
    setMinPrice('');
    setMaxPrice('');
    setLocal({});
    go({ ...values, minPrice: '', maxPrice: '' });
  };

  const active = values.minPrice || values.maxPrice;

  return (
    <form
      onSubmit={applyPrice}
      noValidate
      aria-label="Refine results"
      className="grid items-start gap-3 rounded-xl border bg-card p-4 md:grid-cols-[1fr_1fr_1fr_1fr_auto]"
    >
      <FormField
        label={`Min price (${currency})`}
        hint="Per night"
        error={shown.minPrice}
      >
        {(props) => (
          <Input
            inputMode="decimal"
            placeholder="No minimum"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            {...props}
          />
        )}
      </FormField>
      <FormField label={`Max price (${currency})`} error={shown.maxPrice}>
        {(props) => (
          <Input
            inputMode="decimal"
            placeholder="No maximum"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            {...props}
          />
        )}
      </FormField>
      <FormField label="Minimum rating" error={shown.minRating}>
        {(props) => (
          <NativeSelect
            {...props}
            value={values.minRating}
            onChange={(e) => go({ ...values, minRating: e.target.value })}
            disabled={pending}
          >
            {/* A shared link may hold a rating the list doesn't offer (e.g. 2.5); keep it visible. */}
            {(RATING_OPTIONS.includes(values.minRating as never)
              ? RATING_OPTIONS
              : [...RATING_OPTIONS, values.minRating]
            ).map((r) => (
              <option key={r} value={r}>
                {r === '' ? 'Any rating' : `${r}+`}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <FormField label="Sort by" error={shown.sort}>
        {(props) => (
          <NativeSelect
            {...props}
            value={values.sort}
            onChange={(e) =>
              go({ ...values, sort: e.target.value as HotelSort })
            }
            disabled={pending}
          >
            {HOTEL_SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <div className="flex gap-2 md:mt-6">
        <Button type="submit" variant="secondary" disabled={pending}>
          Apply
        </Button>
        {active ? (
          <Button type="button" variant="ghost" onClick={clear}>
            Clear
          </Button>
        ) : null}
      </div>
    </form>
  );
}
