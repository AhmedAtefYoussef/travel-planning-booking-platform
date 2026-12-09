import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminListSkeleton } from '@/features/admin';
import { AdminAuditSection } from '@/features/admin/server';
import { ROUTES } from '@/shared/config/routes';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Audit log',
  robots: { index: false },
};

/**
 * Audit log (GEN-07): append-only record of admin and moderator actions, filtered by the URL.
 * Rendering: Dynamic SSR, admin-only and per request; the list is read with the visitor's session.
 */
export default async function AdminAuditLogsPage({
  searchParams,
}: PageProps<'/admin/audit-logs'>) {
  const query = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Breadcrumbs
        items={[{ label: 'Admin', href: ROUTES.admin }, { label: 'Audit log' }]}
      />
      <PageHeader
        title="Audit log"
        description="Admin and moderator actions, newest first."
      />
      <Suspense fallback={<AdminListSkeleton />}>
        <AdminAuditSection query={query} />
      </Suspense>
    </main>
  );
}
