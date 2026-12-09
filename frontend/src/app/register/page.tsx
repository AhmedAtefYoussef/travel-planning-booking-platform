import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterForm } from '@/features/account';
import { Skeleton } from '@/shared/ui/skeleton';
import { AuthCard } from '../_components/auth-card';

export const metadata: Metadata = {
  title: 'Create an account',
};

/**
 * Registration (ACC-01). Rendering: static shell, prerendered once; the form is a Client Component
 * (inline validation, then the API's field errors, GEN-02). It logs in right after and returns the
 * guest to the action they started (ACC-10).
 */
export default function RegisterPage() {
  return (
    <AuthCard
      title="Create an account"
      description="Book flights and hotels, plan itineraries and share your trips."
    >
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <RegisterForm />
      </Suspense>
    </AuthCard>
  );
}
