import { ArrowLeft } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/shared/ui/button';

type BackLinkProps = {
  /**
   * Where "back" goes. Pass the full parent URL, including its query string (e.g. the search the
   * user came from), so returning keeps their filters and page (GEN-14).
   */
  href: string;
  /** Name the destination, e.g. "Back to search". */
  children?: ReactNode;
  className?: string;
};

/**
 * One consistent "go up a level" link for detail and edit pages (GEN-14, GEN-17).
 * It uses an explicit href rather than history.back(), so it works the same when the page was
 * opened from a shared link or a new tab.
 */
export function BackLink({
  href,
  children = 'Back',
  className,
}: BackLinkProps) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className={className ?? '-ml-2.5 w-fit'}
    >
      <Link href={href as Route}>
        <ArrowLeft aria-hidden="true" />
        {children}
      </Link>
    </Button>
  );
}
