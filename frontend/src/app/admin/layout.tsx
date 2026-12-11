import { Suspense } from 'react';
import { AdminNav } from '@/features/admin';
import { RequireSection } from '@/features/auth/server';
import { SectionSkeleton } from '../_components/section-skeleton';

/**
 * Administrator console (ADMIN only). Dynamic SSR behind the session check (brief section 9);
 * proxy.ts sets the HTTP status. The tabs keep every section one click away and mark the current one.
 */
export default function Layout({ children }: LayoutProps<'/admin'>) {
  return (
    <Suspense fallback={<SectionSkeleton />}>
      <RequireSection section="/admin">
        <div className="mx-auto w-full max-w-6xl px-4 pt-6">
          <AdminNav />
        </div>
        {children}
      </RequireSection>
    </Suspense>
  );
}
