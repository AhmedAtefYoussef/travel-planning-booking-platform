import type { Metadata } from 'next';
import { AdminOverview } from '@/features/admin';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Admin console',
  robots: { index: false },
};

/** Static cards behind the /admin guard (ADMIN only); the layout renders it per request. */
export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Admin console"
        description="Manage accounts and providers, review bookings and the audit trail."
      />
      <AdminOverview />
    </main>
  );
}
