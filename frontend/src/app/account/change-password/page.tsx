import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChangePasswordView } from '@/features/account/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Change password',
  robots: { index: false },
};

/**
 * Change password (ACC-08) and the forced change after a temporary password (ACC-07a, ACC-13).
 * Rendering: Dynamic SSR (private, per user); the session read sits inside Suspense.
 */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Change password"
        description="Choose a new password for your account."
      />
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-md" />}>
        <ChangePasswordView />
      </Suspense>
    </main>
  );
}
