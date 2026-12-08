import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { NotebookPen, PenLine } from 'lucide-react';
import {
  MyPostList,
  myPostsHref,
  NEW_POST_PATH,
  parsePageParam,
} from '@/features/blog-editor';
import { loadMyPosts } from '@/features/blog-editor/server';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { PageHeader } from '@/shared/ui/page-header';
import { Pagination } from '@/shared/ui/pagination';

export const metadata: Metadata = {
  title: 'My posts',
  robots: { index: false },
};

/**
 * BLG-03: the author's posts, drafts and hidden ones included, newest first, 10 per page (GEN-05),
 * each with its status, date, likes and comments and the actions to edit, view or delete it.
 * Rendering (brief section 9): dynamic SSR per request behind the /blog/mine guard (layout.tsx); the
 * list is private, so nothing is cached.
 */
export default async function MyPostsPage({
  searchParams,
}: PageProps<'/blog/mine'>) {
  const page = parsePageParam((await searchParams).page);
  const result = await loadMyPosts(page);
  const write = (
    <Button asChild>
      <Link href={NEW_POST_PATH as Route}>
        <PenLine aria-hidden="true" />
        Write a post
      </Link>
    </Button>
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="My posts"
        description="Drafts are visible only to you. Published posts appear in the blog and in search."
        actions={write}
      />
      {!result.ok ? (
        <ErrorState
          title="Your posts could not be loaded"
          message={result.reason}
        />
      ) : result.data.items.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={page > 1 ? 'No posts on this page' : 'No posts yet'}
          description={
            page > 1
              ? 'This page is past the end of your list.'
              : 'Share a trip: write a post, save it as a draft and publish it when it is ready.'
          }
          action={
            page > 1 ? (
              <Button asChild variant="outline">
                <Link href={myPostsHref() as Route}>Go to the first page</Link>
              </Button>
            ) : (
              write
            )
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.data.total} {result.data.total === 1 ? 'post' : 'posts'}
          </p>
          <MyPostList posts={result.data.items} />
          <Pagination
            page={result.data.page}
            totalPages={result.data.totalPages}
            hrefFor={myPostsHref}
          />
        </>
      )}
    </main>
  );
}
