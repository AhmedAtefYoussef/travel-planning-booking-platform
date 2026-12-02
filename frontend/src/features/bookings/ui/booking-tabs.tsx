import type { Route } from 'next';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';
import { groupTabHref, kindTabHref } from '../model/hrefs';
import { GROUP_LABELS, KIND_LABELS } from '../model/labels';
import {
  BOOKING_GROUPS,
  BOOKING_KINDS,
  type ListParams,
} from '../model/params';

function Tab({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link
      href={href as Route}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </Link>
  );
}

/** Kind and group filters as plain links: the URL stays the only state, and page resets to 1. */
export function BookingTabs({ params }: { params: ListParams }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <nav aria-label="Booking type" className="flex gap-1">
        {BOOKING_KINDS.map((kind) => (
          <Tab
            key={kind}
            href={kindTabHref(params, kind)}
            active={kind === params.kind}
          >
            {KIND_LABELS[kind]}
          </Tab>
        ))}
      </nav>
      <nav aria-label="Booking status" className="flex flex-wrap gap-1">
        {BOOKING_GROUPS.map((group) => (
          <Tab
            key={group}
            href={groupTabHref(params, group)}
            active={group === params.group}
          >
            {GROUP_LABELS[group]}
          </Tab>
        ))}
      </nav>
    </div>
  );
}
