import type { Metadata } from 'next';
import { Suspense } from 'react';
import { blogHref, parsePage } from '@/features/blog';
import { listPosts, PostResults } from '@/features/blog/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Travel blog',
  description: 'Stories, tips and trip reports from travellers.',
};

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * FE-14 blog listing (BLG-02): published posts, newest first, 10 per page (GEN-05). Rendering
 * (brief section 9): dynamic SSR. The header is the static shell; the list depends on the URL and on
 * live likes and comments, so it renders per request inside Suspense and is never cached. The page
 * lives in the URL, so Back returns to it (GEN-14). A load failure is thrown to error.tsx, which
 * offers Retry (GEN-16).
 */
export default function BlogPage({ searchParams }: PageProps<'/blog'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <PageHeader
        title="Travel blog"
        description="Stories and tips from fellow travellers."
      />
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams as Promise<SearchParams>} />
      </Suspense>
    </main>
  );
}

async function Results({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const page = parsePage((await searchParams).page);
  return (
    <PostResults
      result={await listPosts(page)}
      hrefFor={blogHref}
      empty={{
        title: 'No posts yet',
        description: 'Published travel stories will appear here, newest first.',
      }}
    />
  );
}

function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Loading posts" className="grid gap-4">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-40 w-full rounded-xl" />
      ))}
    </div>
  );
}
