import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NotificationsView } from '@/features/notifications/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Notifications',
  robots: { index: false },
};

/**
 * Notifications (GEN-01, FE-04): `?filter=unread&page=`. Rendering: Dynamic SSR, because the list is
 * private and read with the visitor's cookie on every request; the reader sits inside Suspense. The
 * header bell is a Client Component that polls the unread count.
 */
export default function Page({
  searchParams,
}: PageProps<'/account/notifications'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Notifications"
        description="Booking, refund, schedule-change and account updates."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <NotificationsView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
