import { NotebookPen } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { Page } from '@/shared/api/types';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import type { PostSummary } from '../api/posts.server';
import { PostList } from './post-card';

type PostResultsProps = {
  result: Page<PostSummary>;
  /** URL of a given page of this same listing (GEN-05: 10 per page). */
  hrefFor: (page: number) => string;
  empty: { title: string; description: string };
};

/**
 * A page of posts with its states (GEN-04): a friendly empty state (or a way back to page 1 when
 * the page is past the end), the count and the pagination. Load failures are thrown by the loader
 * and shown by the route's error boundary with a Retry button (GEN-16).
 */
export function PostResults({ result, hrefFor, empty }: PostResultsProps) {
  const { items, page, total, totalPages } = result;

  if (items.length === 0) {
    const pastTheEnd = page > 1 && total > 0;
    return (
      <EmptyState
        icon={NotebookPen}
        title={pastTheEnd ? 'No posts on this page' : empty.title}
        description={
          pastTheEnd
            ? 'This page is past the end of the list.'
            : empty.description
        }
        action={
          pastTheEnd ? (
            <Button asChild variant="outline">
              <Link href={hrefFor(1) as Route}>Go to the first page</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        {total} {total === 1 ? 'post' : 'posts'}
      </p>
      <PostList posts={items} />
      <Pagination page={page} totalPages={totalPages} hrefFor={hrefFor} />
    </div>
  );
}
