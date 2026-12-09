'use client';

import { ROUTES } from '@/shared/config/routes';
import { RouteError } from '@/shared/ui/route-error';

/** The budget could not load (GEN-16), e.g. no exchange rate is cached yet: retry, or go back. */
export default function BudgetError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8">
      <RouteError
        error={error}
        retry={retry}
        backHref={ROUTES.myItineraries}
        backLabel="Back to my itineraries"
      />
    </main>
  );
}
