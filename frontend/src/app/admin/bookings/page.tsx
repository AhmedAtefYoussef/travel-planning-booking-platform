import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AdminListSkeleton } from '@/features/admin';
import { AdminBookingsSection } from '@/features/admin/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Bookings',
  robots: { index: false },
};

/**
 * Admin bookings (ACC-17): read-only, filtered by the URL (GET form), 10 per page.
 * Rendering: Dynamic SSR, admin-only and per request; the list is read with the visitor's session.
 */
export default async function AdminBookingsPage({
  searchParams,
}: PageProps<'/admin/bookings'>) {
  const query = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Bookings"
        description="Every flight booking and hotel reservation, newest first."
        actions={
          <Button asChild variant="outline">
            <Link href={ROUTES.admin as Route}>Admin console</Link>
          </Button>
        }
      />
      <Suspense fallback={<AdminListSkeleton />}>
        <AdminBookingsSection query={query} />
      </Suspense>
    </main>
  );
}
