'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import type { ProviderSearch } from '../api/admin-api';
import {
  PROVIDER_KIND_LABELS,
  PROVIDER_QUERY_MAX,
  providerOptionLabel,
  type ProviderKind,
} from '../model/providers-filters';
import { describeActionError } from '../model/account-actions';
import type { AdminProvider } from '../model/types';
import { useDebouncedValue } from './use-debounced-value';

export type ProviderSearchFn = (
  search: ProviderSearch,
  signal?: AbortSignal,
) => Promise<AdminProvider[]>;

type Results =
  | { key: string; items: AdminProvider[]; error?: undefined }
  | { key: string; items?: undefined; error: string };

/**
 * Searchable list of active airlines or hotels (ACC-13). Debounced; a newer search cancels the
 * previous one. The parent keeps the selection so the form value and the picker never disagree.
 */
export function ProviderPicker({
  kind,
  search,
  selected,
  onSelect,
  error,
  debounceMs = 300,
}: {
  kind: ProviderKind;
  search: ProviderSearchFn;
  selected: AdminProvider | null;
  onSelect: (provider: AdminProvider | null) => void;
  error?: string;
  debounceMs?: number;
}) {
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), debounceMs);
  const key = `${kind}|${q}`;
  const [results, setResults] = useState<Results | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    search({ type: kind, q, status: 'ACTIVE' }, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setResults({ key, items });
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setResults({ key, error: describeActionError(e) });
      });
    return () => controller.abort();
  }, [search, kind, q, key]);

  const label = PROVIDER_KIND_LABELS[kind];
  const current = results?.key === key ? results : null;

  return (
    <FormField label={label} error={error} required>
      {(control) =>
        selected ? (
          <div
            id={control.id}
            className="flex items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-2"
          >
            <span className="min-w-0 break-words">
              {providerOptionLabel(selected)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onSelect(null)}
            >
              Change
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            <Input
              {...control}
              type="search"
              value={text}
              maxLength={PROVIDER_QUERY_MAX}
              placeholder={`Search active ${label.toLowerCase()}s by name`}
              autoComplete="off"
              onChange={(event) => setText(event.target.value)}
            />
            {current === null ? (
              <Spinner label="Searching" />
            ) : current.error !== undefined ? (
              <p role="alert" className="text-sm text-destructive">
                {current.error}
              </p>
            ) : current.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No active {label.toLowerCase()} matches.
              </p>
            ) : (
              <ul className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border p-1">
                {current.items.map((provider) => (
                  <li key={provider.id}>
                    <button
                      type="button"
                      className="w-full rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                      onClick={() => onSelect(provider)}
                    >
                      {providerOptionLabel(provider)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      }
    </FormField>
  );
}
