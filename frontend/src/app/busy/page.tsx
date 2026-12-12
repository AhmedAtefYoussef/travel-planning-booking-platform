import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BusyActions } from './busy-actions';

export const metadata: Metadata = {
  title: 'Please wait a moment',
  robots: { index: false },
};

/**
 * Shown when the API is rate limiting a signed-in visitor's page load (429). The session is not affected;
 * the page explains the wait and offers the section they were opening (GEN-16). Static shell.
 */
export default function BusyPage() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-semibold">Too many requests</h1>
      <p className="text-muted-foreground">
        Please wait about a minute, then try again. Your session is not
        affected.
      </p>
      <Suspense fallback={null}>
        <BusyActions />
      </Suspense>
    </main>
  );
}
