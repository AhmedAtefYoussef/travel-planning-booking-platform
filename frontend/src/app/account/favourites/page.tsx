import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FavouritesView } from '@/features/favourites/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Favourites',
  robots: { index: false },
};

/**
 * Favourites (BON-02): `?filter=hotels|itineraries&page=`. Rendering: Dynamic SSR, because the list
 * is private and read with the visitor's cookie on every request; the reader sits inside Suspense.
 * Travellers only (proxy.ts sends other roles away; the API answers 403 anyway).
 */
export default function Page({
  searchParams,
}: PageProps<'/account/favourites'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Favourites"
        description="Hotels and public itineraries you saved."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <FavouritesView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
