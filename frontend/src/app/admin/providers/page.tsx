import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AdminListSkeleton } from '@/features/admin';
import { AdminProvidersSection } from '@/features/admin/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Providers',
  robots: { index: false },
};

/**
 * Admin providers (ACC-15): airlines and hotels filtered by the URL (GET form), 10 per page;
 * deactivate and reactivate are client islands that refresh the list.
 * Rendering: Dynamic SSR, admin-only and per request; the list is read with the visitor's session.
 */
export default async function AdminProvidersPage({
  searchParams,
}: PageProps<'/admin/providers'>) {
  const query = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Providers"
        description="Airlines and hotels. A deactivated provider is hidden from search and takes no new bookings."
        actions={
          <Button asChild variant="outline">
            <Link href={ROUTES.admin as Route}>Admin console</Link>
          </Button>
        }
      />
      <Suspense fallback={<AdminListSkeleton />}>
        <AdminProvidersSection query={query} />
      </Suspense>
    </main>
  );
}
