import type { Metadata } from 'next';
import { Suspense } from 'react';
import { blogHref, parsePage, parseSearch } from '@/features/blog';
import { listPosts, PostResults, PostSearchForm } from '@/features/blog/server';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Travel blog',
  description: 'Stories, tips and trip reports from travellers.',
  alternates: { canonical: '/blog' },
};

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * FE-14 blog listing (BLG-02) and search (BLG-09): published posts, 10 per page (GEN-05). Without a
 * keyword the newest come first; with `?q=` the API searches title, tags and author name and
 * orders by likes + comments, and the page shows that order untouched. Rendering (brief section
 * 9): dynamic SSR. The header is the static shell; the list depends on the URL and on live likes and
 * comments, so it renders per request inside Suspense and is never cached. The page and keyword live
 * in the URL, so Back returns to them (GEN-14). A load failure is thrown to error.tsx, which offers
 * Retry (GEN-16).
 */
export default function BlogPage({ searchParams }: PageProps<'/blog'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <Suspense fallback={<ShellSkeleton />}>
        <Content searchParams={searchParams as Promise<SearchParams>} />
      </Suspense>
    </main>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const q = parseSearch(params.q);
  return (
    <>
      <PageHeader
        title={q ? `Search results for "${q}"` : 'Travel blog'}
        description={
          q
            ? 'Most liked and commented posts first.'
            : 'Stories and tips from fellow travellers.'
        }
      />
      <PostSearchForm q={q} />
      <Suspense fallback={<ResultsSkeleton />}>
        <Results page={page} q={q} />
      </Suspense>
    </>
  );
}

async function Results({ page, q }: { page: number; q?: string }) {
  return (
    <PostResults
      result={await listPosts(page, q)}
      hrefFor={(p) => blogHref(p, q)}
      empty={
        q
          ? {
              title: 'No results',
              description: `No published posts match "${q}". Try another keyword, a tag or an author name.`,
            }
          : {
              title: 'No posts yet',
              description:
                'Published travel stories will appear here, newest first.',
            }
      }
    />
  );
}

function ShellSkeleton() {
  return (
    <div role="status" aria-label="Loading the blog" className="grid gap-4">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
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
