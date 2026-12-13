import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminListSkeleton } from '@/features/admin';
import { AdminAnalyticsSection } from '@/features/admin/server';
import { ROUTES } from '@/shared/config/routes';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Analytics',
  robots: { index: false },
};

/**
 * Admin analytics (BON-01): bookings and revenue per provider over a period, set by the URL (GET form).
 * Rendering: Dynamic SSR, admin-only and per request; the figures are read with the visitor's session.
 */
export default async function AdminAnalyticsPage({
  searchParams,
}: PageProps<'/admin/analytics'>) {
  const query = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Breadcrumbs
        items={[{ label: 'Admin', href: ROUTES.admin }, { label: 'Analytics' }]}
      />
      <PageHeader
        title="Analytics"
        description="Paid bookings and revenue per airline and hotel, counted on the day of payment."
      />
      <Suspense fallback={<AdminListSkeleton />}>
        <AdminAnalyticsSection query={query} />
      </Suspense>
    </main>
  );
}
