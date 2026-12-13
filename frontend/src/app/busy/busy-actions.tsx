'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { safeNextPath } from '@/features/auth';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';

/** "Try again" returns to the section the visitor was opening (a same-site path only); home is always offered. */
export function BusyActions() {
  const next = safeNextPath(useSearchParams().get('next'), ROUTES.home);
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Button asChild>
        <Link href={next as Route}>Try again</Link>
      </Button>
      <Button asChild variant="outline">
        <Link href={ROUTES.home}>Back to the home page</Link>
      </Button>
    </div>
  );
}
