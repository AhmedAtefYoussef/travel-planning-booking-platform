import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/features/account';
import { Skeleton } from '@/shared/ui/skeleton';
import { AuthCard } from '../_components/auth-card';

export const metadata: Metadata = {
  title: 'Log in',
  robots: { index: false },
};

/**
 * Login (ACC-04, ACC-05, ACC-10). Rendering: static shell, prerendered once; the form is a Client
 * Component because it reads `?next=` and posts to the API from the browser, so the httpOnly
 * cookies are set first-party (ACC-19). Nothing here is per user, so nothing is fetched on the server.
 */
export default function LoginPage() {
  return (
    <AuthCard
      title="Log in"
      description="Welcome back. Sign in to book, review and plan trips."
    >
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
