'use client';

import { Flag } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth, withNext } from '@/features/auth';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import type { ReportTarget } from '../model/report';
import { ReportButton } from './report-button';

/**
 * GEN-09: the Report control for a review or an itinerary on a page that is cached for everyone, so
 * the session is read in the browser (ACC-19). Guests get a login link that returns to the page
 * (ACC-10); the item's own author and every role except USER see nothing, as the API would refuse
 * them (ACC-11).
 */
export function ReportAction({
  targetType,
  targetId,
  authorId,
  itemName,
}: {
  targetType: ReportTarget;
  targetId: string;
  /** Who wrote the item: nobody reports their own. */
  authorId: string;
  itemName: string;
}) {
  const { state } = useAuth();
  const pathname = usePathname();

  if (state.status === 'loading') return null;
  if (state.status === 'guest')
    return (
      <Button asChild variant="ghost" size="sm">
        <Link
          href={withNext(ROUTES.login, pathname) as Route}
          aria-label={`Log in to report ${itemName}`}
        >
          <Flag aria-hidden="true" />
          Log in to report
        </Link>
      </Button>
    );
  if (state.user.role !== 'USER' || state.user.id === authorId) return null;
  return (
    <ReportButton
      targetType={targetType}
      targetId={targetId}
      itemName={itemName}
    />
  );
}
