import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VerifyEmail } from '@/features/account';
import { Skeleton } from '@/shared/ui/skeleton';
import { AuthCard } from '../_components/auth-card';

export const metadata: Metadata = {
  title: 'Verify your email',
  robots: { index: false },
  // The URL carries the verification token: never send it to other sites.
  referrer: 'no-referrer',
};

/**
 * Email verification from the emailed link (ACC-02). Rendering: static shell, prerendered once; the
 * Client Component reads `?token=` in the browser, so the token never reaches the Next.js server logs.
 */
export default function VerifyEmailPage() {
  return (
    <AuthCard
      title="Verify your email"
      description="The link from the email works once, for 24 hours."
    >
      <Suspense fallback={<Skeleton className="h-24 w-full" />}>
        <VerifyEmail />
      </Suspense>
    </AuthCard>
  );
}
