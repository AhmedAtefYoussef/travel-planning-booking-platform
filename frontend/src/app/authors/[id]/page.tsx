import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { authorPath, isObjectId, parsePage } from '@/features/blog';
import { AuthorProfile, getAuthorPage } from '@/features/blog/server';
import { Skeleton } from '@/shared/ui/skeleton';
import { ROUTES } from '@/shared/config/routes';
import { BackLink } from '@/shared/ui/back-link';

type Params = Promise<{ id: string }>;
type SearchParams = Record<string, string | string[] | undefined>;

/** SEO (brief section 9): the author's name, from the same cached loader as the page. */
export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const author = isObjectId(id) ? await getAuthorPage(id, 1, 1) : null;
  if (!author) return { title: 'Author not found', robots: { index: false } };
  const description = `Travel posts and public itineraries by ${author.name}.`;
  return {
    title: author.name,
    description,
    alternates: { canonical: authorPath(id) },
    openGraph: {
      type: 'profile',
      title: author.name,
      description,
    },
  };
}

/**
 * ISR needs at least one param at build time (Cache Components). The placeholder fails the id check,
 * so the build renders the not-found page without calling the API; each real author is rendered on
 * first visit and then served from the cache.
 */
export function generateStaticParams() {
  return [{ id: '__placeholder__' }];
}

/**
 * FE-14 public author page (BLG-12). Rendering (brief section 9): ISR. The page is built from a
 * cookie-free, cached loader shared by every visitor (see getAuthorPage), so it is fast, indexable
 * and holds no visitor's data. The posts and itineraries page numbers come from the URL.
 */
export default function AuthorPageRoute({
  params,
  searchParams,
}: PageProps<'/authors/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <BackLink href={ROUTES.blog}>Back to the blog</BackLink>
      <Suspense fallback={<AuthorSkeleton />}>
        <AuthorSection
          params={params}
          searchParams={searchParams as Promise<SearchParams>}
        />
      </Suspense>
    </main>
  );
}

async function AuthorSection({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  const query = await searchParams;
  const author = await getAuthorPage(
    id,
    parsePage(query.page),
    parsePage(query.itinerariesPage),
  );
  if (!author) notFound();
  return <AuthorProfile author={author} />;
}

function AuthorSkeleton() {
  return (
    <div role="status" aria-label="Loading author" className="grid gap-4">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
