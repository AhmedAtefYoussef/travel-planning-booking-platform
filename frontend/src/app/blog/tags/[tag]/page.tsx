import { ArrowLeft } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { isTag, parsePage, tagHref, tagPath } from '@/features/blog';
import { listTagPosts, PostResults } from '@/features/blog/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';
import { Skeleton } from '@/shared/ui/skeleton';

type Params = Promise<{ tag: string }>;
type SearchParams = Record<string, string | string[] | undefined>;

/** The URL carries the tag; the API matches it ignoring case, so the page shows it lower-cased. */
function cleanTag(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const tag = cleanTag((await params).tag);
  if (!isTag(tag)) return { title: 'Tag not found', robots: { index: false } };
  return {
    title: `Posts tagged #${tag}`,
    description: `Travel stories and tips tagged ${tag}.`,
    alternates: { canonical: tagPath(tag) },
  };
}

/**
 * BLG-08 tag page: the published posts carrying one tag, newest first, 10 per page (GEN-05), from
 * GET /api/tags/{tag}/posts. Rendering (brief section 9): dynamic SSR like the listing, inside
 * Suspense. A tag the API does not accept (not 1-30 characters) is a 404 without asking it. A tag
 * with no posts gets the friendly empty state.
 */
export default function TagPage({
  params,
  searchParams,
}: PageProps<'/blog/tags/[tag]'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2.5 w-fit">
        <Link href={ROUTES.blog as Route}>
          <ArrowLeft aria-hidden="true" />
          Back to the blog
        </Link>
      </Button>
      <Suspense fallback={<TagSkeleton />}>
        <TagPosts
          params={params}
          searchParams={searchParams as Promise<SearchParams>}
        />
      </Suspense>
    </main>
  );
}

async function TagPosts({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const tag = cleanTag((await params).tag);
  if (!isTag(tag)) notFound();
  const page = parsePage((await searchParams).page);
  const result = await listTagPosts(tag, page);
  return (
    <>
      <PageHeader
        title={`Posts tagged #${tag}`}
        description="Published posts with this tag, newest first."
      />
      <PostResults
        result={result}
        hrefFor={(p) => tagHref(tag, p)}
        empty={{
          title: `No posts tagged #${tag}`,
          description:
            'No published post carries this tag yet. Browse the blog for other stories.',
        }}
      />
    </>
  );
}

function TagSkeleton() {
  return (
    <div role="status" aria-label="Loading posts" className="grid gap-4">
      <Skeleton className="h-9 w-64" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-40 w-full rounded-xl" />
      ))}
    </div>
  );
}
