import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminListSkeleton, CreateModeratorAction } from '@/features/admin';
import { AdminAccountsSection } from '@/features/admin/server';
import { ROUTES } from '@/shared/config/routes';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Accounts',
  robots: { index: false },
};

/**
 * Admin accounts (ACC-14, ACC-13, ACC-16, ACC-07a): filtered by the URL (GET form), 10 per page;
 * the row actions and the create-moderator dialog are client islands that refresh the list.
 * Rendering: Dynamic SSR, admin-only and per request; the list is read with the visitor's session.
 */
export default async function AdminAccountsPage({
  searchParams,
}: PageProps<'/admin/accounts'>) {
  const query = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Breadcrumbs
        items={[{ label: 'Admin', href: ROUTES.admin }, { label: 'Accounts' }]}
      />
      <PageHeader
        title="Accounts"
        description="Find accounts, create moderators, reset passwords, suspend or reactivate."
        actions={
          <div className="flex flex-wrap gap-2">
            <CreateModeratorAction />
          </div>
        }
      />
      <Suspense fallback={<AdminListSkeleton />}>
        <AdminAccountsSection query={query} />
      </Suspense>
    </main>
  );
}
