import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetPasswordForm } from '@/features/account';
import { Skeleton } from '@/shared/ui/skeleton';
import { AuthCard } from '../_components/auth-card';

export const metadata: Metadata = {
  title: 'Choose a new password',
  robots: { index: false },
  // The URL carries the reset token: never send it to other sites.
  referrer: 'no-referrer',
};

/**
 * Reset password from the emailed link (ACC-07). Rendering: static shell, prerendered once; the form
 * is a Client Component because it reads `?token=` in the browser, so the token never reaches the
 * Next.js server logs or cache.
 */
export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Choose a new password"
      description="The link from the email works once, for 30 minutes."
    >
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
