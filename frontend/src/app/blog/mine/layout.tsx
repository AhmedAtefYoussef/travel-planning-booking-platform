import { Suspense } from 'react';
import { RequireSection } from '@/features/auth/server';
import { SectionSkeleton } from '../../_components/section-skeleton';

/** The author's own posts and the editor (USER only). Dynamic SSR behind the session check (brief section 9); proxy.ts sets the HTTP status. */
export default function Layout({ children }: LayoutProps<'/blog/mine'>) {
  return (
    <Suspense fallback={<SectionSkeleton />}>
      <RequireSection section="/blog/mine">{children}</RequireSection>
    </Suspense>
  );
}
