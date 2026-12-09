import type { Route } from 'next';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import type { ListFailure } from '../model/types';

/** Loading state of an admin list while the API answers (GEN-16). */
export function AdminListSkeleton() {
  return (
    <div className="grid gap-4" role="status" aria-label="Loading">
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/**
 * The API failed. A 400 with field errors is shown next to the filters, so only a short note is
 * needed here; any other failure gets an error block with a reload link (GEN-16).
 */
export function ListFailureNotice({
  failure,
  retryHref,
}: {
  failure: ListFailure;
  retryHref: string;
}) {
  if (Object.keys(failure.fieldErrors).length > 0)
    return (
      <p className="text-sm text-muted-foreground">
        Some filters are not valid. Fix them and apply again.
      </p>
    );
  return (
    <div className="grid gap-3">
      <ErrorState message={failure.message} />
      <div className="flex justify-center">
        <Button asChild variant="outline">
          <Link href={retryHref as Route}>Try again</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * An admin list with no rows (GEN-04). Three cases, each with a way forward: a page past the end
 * (e.g. an old link after rows were removed) goes back to the first page; filters that match
 * nothing can be cleared; a list that is really empty just says so.
 */
export function AdminListEmpty({
  title,
  page,
  filtered,
  filteredText,
  noneText,
  clearHref,
  firstPageHref,
}: {
  title: string;
  page: number;
  filtered: boolean;
  filteredText: string;
  noneText: string;
  /** The list without filters. */
  clearHref: string;
  /** The same filters on page 1. */
  firstPageHref: string;
}) {
  if (page > 1)
    return (
      <EmptyState
        title="This page is past the end of the list"
        description="The list is shorter than this page number. Go back to the first page."
        action={
          <Button asChild variant="outline">
            <Link href={firstPageHref as Route}>Go to the first page</Link>
          </Button>
        }
      />
    );
  return (
    <EmptyState
      title={title}
      description={filtered ? filteredText : noneText}
      action={
        filtered ? (
          <Button asChild variant="outline">
            <Link href={clearHref as Route}>Clear filters</Link>
          </Button>
        ) : undefined
      }
    />
  );
}
