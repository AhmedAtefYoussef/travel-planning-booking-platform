import { useEffect, useMemo, useState } from 'react';
import type { UseFormSetError } from 'react-hook-form';
import type { z } from 'zod';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { quoteFlight, type FlightQuote } from '../api/checkout-api';
import {
  toBookingBody,
  type FlightBookingBody,
  type FlightSelection,
  type passengerFormSchema,
} from '../model/passengers';

const QUOTE_DEBOUNCE_MS = 500;

type Schema = ReturnType<typeof passengerFormSchema>;
type FormIn = z.input<Schema>;
type QuoteResult = { key: string; quote?: FlightQuote; error?: string };

/**
 * The live price of a flight booking while the passenger form is filled in (FLT-21). Once the whole
 * form validates, its booking body is quoted by the API (debounced, and cancelled when the details
 * change again). The body is serialised to a key so a result is only trusted for the exact details it
 * was priced for.
 */
export function useFlightQuote({
  schema,
  values,
  selection,
  firstDate,
  setError,
}: {
  schema: Schema;
  values: unknown;
  selection: FlightSelection;
  firstDate: string;
  setError: UseFormSetError<FormIn>;
}) {
  // null while any passenger detail is still invalid: nothing to price yet.
  const bodyKey = useMemo(() => {
    const parsed = schema.safeParse(values);
    return parsed.success
      ? JSON.stringify(toBookingBody(selection, parsed.data, firstDate))
      : null;
  }, [schema, values, selection, firstDate]);

  const [result, setResult] = useState<QuoteResult | null>(null);
  useEffect(() => {
    if (!bodyKey) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const body = JSON.parse(bodyKey) as FlightBookingBody;
      quoteFlight(body, controller.signal)
        .then((quote) => setResult({ key: bodyKey, quote }))
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          // The API may blame one passenger: show it on that field, not only in the summary.
          const message = applyApiErrors(e, setError, ['passengers'], {
            focus: false,
          });
          setResult({
            key: bodyKey,
            error: message ?? 'Check the highlighted passenger details.',
          });
        });
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [bodyKey, setError]);

  const current = result && result.key === bodyKey ? result : null;
  // While a changed selection is re-quoted, keep showing the last price (with a spinner on the total).
  const shownQuote = current?.quote ?? (bodyKey ? result?.quote : undefined);
  return {
    ready: bodyKey !== null,
    loading: bodyKey !== null && current === null,
    shownQuote,
    error: current?.error,
    /** The currency of the quote for exactly the current details, if there is one. */
    currency: current?.quote?.currency,
  };
}
