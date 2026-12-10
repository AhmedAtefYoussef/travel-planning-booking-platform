import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProfileView } from '@/features/account/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Profile',
  robots: { index: false },
};

/**
 * Profile (ACC-09) and self-deactivation (ACC-12). Rendering: Dynamic SSR, because the profile is
 * private and read with the visitor's cookie on every request; the reader sits inside Suspense.
 */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Profile"
        description="Your name, phone and preferred currency."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-xl" />}>
        <ProfileView />
      </Suspense>
    </main>
  );
}
