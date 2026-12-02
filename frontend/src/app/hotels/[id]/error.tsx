'use client';

import { ROUTES } from '@/shared/config/routes';
import { RouteError } from '@/shared/ui/route-error';

/** The hotel page could not load (GEN-16): retry it, or go back to hotel search. */
export default function HotelError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8">
      <RouteError
        error={error}
        retry={retry}
        backHref={ROUTES.hotels}
        backLabel="Back to hotel search"
      />
    </main>
  );
}
