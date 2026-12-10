import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';

/**
 * Filters as a plain GET form: submitting writes the URL search params, so it works without
 * JavaScript and every filtered view is linkable. Submitting always returns to page 1.
 */
export function FilterForm({
  action,
  label,
  active,
  children,
}: {
  action: string;
  label: string;
  /** Whether any filter is set (shows the clear link). */
  active: boolean;
  children: ReactNode;
}) {
  return (
    <form
      method="get"
      action={action}
      aria-label={label}
      className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {children}
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit">Apply filters</Button>
        {active ? (
          <Button asChild variant="ghost">
            <Link href={action as Route}>Clear filters</Link>
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export type FilterOption = { value: string; label: string };

/** A native select so the form submits without JavaScript. */
export function FilterSelect({
  name,
  label,
  value,
  options,
  allLabel,
  error,
}: {
  name: string;
  label: string;
  value?: string;
  options: readonly FilterOption[];
  allLabel: string;
  error?: string;
}) {
  return (
    <FormField label={label} error={error}>
      {(control) => (
        <NativeSelect {...control} name={name} defaultValue={value ?? ''}>
          <option value="">{allLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FormField>
  );
}

export function FilterDate({
  name,
  label,
  value,
  error,
}: {
  name: string;
  label: string;
  value?: string;
  error?: string;
}) {
  return (
    <FormField label={label} error={error}>
      {(control) => (
        <Input {...control} type="date" name={name} defaultValue={value} />
      )}
    </FormField>
  );
}

export function FilterText({
  name,
  label,
  value,
  hint,
  error,
  maxLength,
}: {
  name: string;
  label: string;
  value?: string;
  hint?: string;
  error?: string;
  maxLength?: number;
}) {
  return (
    <FormField label={label} hint={hint} error={error}>
      {(control) => (
        <Input
          {...control}
          type="text"
          name={name}
          defaultValue={value}
          maxLength={maxLength}
          autoComplete="off"
          spellCheck={false}
        />
      )}
    </FormField>
  );
}
