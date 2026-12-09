'use client';

import { ROUTES } from '@/shared/config/routes';
import { RouteError } from '@/shared/ui/route-error';

/** An author page could not load (GEN-16): retry it, or go to the blog. */
export default function AuthorError({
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
        backHref={ROUTES.blog}
        backLabel="Back to the blog"
      />
    </main>
  );
}
