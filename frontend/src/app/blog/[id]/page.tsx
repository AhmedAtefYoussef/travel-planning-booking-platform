import { ArrowLeft } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { isPostId, PostActions, PostComments } from '@/features/blog';
import { getPublishedPost, PostArticle } from '@/features/blog/server';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

type Params = Promise<{ id: string }>;

/** SEO (brief section 9): the post's own title and excerpt, shared with the page via the cache. */
export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const post = isPostId(id) ? await getPublishedPost(id) : null;
  // Not-found renders inside a streamed boundary (HTTP 200), so keep such pages out of search engines.
  if (!post) return { title: 'Post not found', robots: { index: false } };
  return {
    title: post.title,
    description: post.excerpt,
    authors: [{ name: post.author.name }],
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.excerpt,
      publishedTime: post.publishedAt ?? undefined,
      tags: post.tags,
      // Relative /uploads/... URL, made absolute by the root layout's metadataBase (SITE_URL).
      images: post.images.slice(0, 1),
    },
  };
}

/**
 * ISR needs at least one param at build time (Cache Components). This placeholder fails isPostId,
 * so the build renders the not-found page without calling the API; each real post is rendered on
 * its first visit and then served from the ISR cache.
 */
export function generateStaticParams() {
  return [{ id: '__placeholder__' }];
}

/**
 * FE-14 published post page (BLG-02). Rendering (brief section 9): ISR. The HTML of each post is
 * rendered once and cached (see generateStaticParams), from a cookie-free loader shared by every
 * visitor and revalidated by its post tag, so the page is fast and indexable. Liking, commenting
 * and reporting (BLG-05, BLG-06, BLG-07, GEN-09) are Client Components on top of it: they read the
 * session and the comments in the browser, so the cached HTML holds no visitor's data (ACC-19).
 */
export default function PostPage({ params }: PageProps<'/blog/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2.5 w-fit">
        <Link href={ROUTES.blog as Route}>
          <ArrowLeft aria-hidden="true" />
          Back to the blog
        </Link>
      </Button>
      <Suspense fallback={<PostSkeleton />}>
        <PostSection params={params} />
      </Suspense>
    </main>
  );
}

async function PostSection({ params }: { params: Params }) {
  const { id } = await params;
  if (!isPostId(id)) notFound();
  const post = await getPublishedPost(id);
  if (!post) notFound();
  // Only what the client actions need, so the post body is not sent to the browser twice.
  const { title, likeCount } = post;
  return (
    <>
      <PostArticle
        post={post}
        footer={<PostActions post={{ id, title, likeCount }} />}
      />
      <PostComments postId={post.id} />
    </>
  );
}

function PostSkeleton() {
  return (
    <div role="status" aria-label="Loading post" className="grid gap-4">
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-64 w-full rounded-lg" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
