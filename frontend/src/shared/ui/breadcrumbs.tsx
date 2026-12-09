import { ChevronRight } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';

export interface Crumb {
  label: string;
  /** Omit for the current page (always the last crumb). */
  href?: string;
}

type BreadcrumbsProps = {
  items: readonly Crumb[];
  className?: string;
};

/**
 * Where-am-I trail for pages nested two or more levels deep (GEN-14), e.g.
 * Blog › #cairo › "A week in Cairo". The last crumb is the current page and is not a link.
 * Works in Server Components: it renders plain links and needs no client state.
 */
export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  if (items.length === 0) return null;
  const lastIndex = items.length - 1;

  return (
    <nav aria-label="Breadcrumb" className={cn('text-sm', className)}>
      <ol className="flex flex-wrap items-center gap-1 text-muted-foreground">
        {items.map((item, index) => {
          const current = index === lastIndex;
          return (
            <li
              key={`${index}-${item.label}`}
              className="flex min-w-0 items-center gap-1"
            >
              {current || !item.href ? (
                <span
                  aria-current={current ? 'page' : undefined}
                  className={cn(
                    'max-w-[16rem] truncate',
                    current && 'font-medium text-foreground',
                  )}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href as Route}
                  className="max-w-[12rem] truncate rounded-sm hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {item.label}
                </Link>
              )}
              {current ? null : (
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
