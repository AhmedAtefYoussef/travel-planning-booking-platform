import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AdminListSkeleton, DirectModerationForm } from '@/features/admin';
import { AdminReportsSection } from '@/features/admin/server';
import { ROUTES } from '@/shared/config/routes';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Reports',
  robots: { index: false },
};

/**
 * Admin moderation (GEN-09, GEN-10, FE-15): reports filtered by the URL (GET form), OPEN first,
 * 10 per page, with dismiss / hide / delete; plus direct hide or delete of any item by id.
 * Rendering: Dynamic SSR, admin-only and per request; the list is read with the visitor's session.
 */
export default async function AdminReportsPage({
  searchParams,
}: PageProps<'/admin/reports'>) {
  const query = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Breadcrumbs
        items={[{ label: 'Admin', href: ROUTES.admin }, { label: 'Reports' }]}
      />
      <PageHeader
        title="Reports"
        description="Content reported by users. Dismiss a report, or hide or delete the content."
        actions={
          <Button asChild variant="outline">
            <Link href={ROUTES.admin as Route}>Admin console</Link>
          </Button>
        }
      />
      <Suspense fallback={<AdminListSkeleton />}>
        <AdminReportsSection query={query} />
      </Suspense>
      <DirectModerationForm />
    </main>
  );
}
