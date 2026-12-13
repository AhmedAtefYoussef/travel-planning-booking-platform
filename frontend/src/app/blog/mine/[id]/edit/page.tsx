import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import {
  DeletePostButton,
  isPostId,
  isPublic,
  MY_POSTS_PATH,
  PostForm,
  PostPhotos,
  PostStatusBadges,
  postPath,
} from '@/features/blog-editor';
import {
  loadMyPost,
  loadMyPublicItineraries,
} from '@/features/blog-editor/server';
import { Button } from '@/shared/ui/button';
import { ErrorState } from '@/shared/ui/error-state';
import { PageHeader } from '@/shared/ui/page-header';
import { Separator } from '@/shared/ui/separator';

export async function generateMetadata({
  params,
}: PageProps<'/blog/mine/[id]/edit'>): Promise<Metadata> {
  const { id } = await params;
  const result = isPostId(id) ? await loadMyPost(id) : null;
  return {
    title: result?.ok ? `Edit: ${result.data.title}` : 'Edit post',
    robots: { index: false },
  };
}

/**
 * BLG-04: the author edits one of their posts: title, body and tags (BLG-08), the public itinerary
 * shown with it (BLG-13), publishing it or moving
 * it back to drafts, its photos (BLG-10), or deletes it after confirming (GEN-03). Rendering (brief
 * section 9): dynamic SSR per request behind the /blog/mine guard, with Client Components for the
 * changes. Another user's post looks exactly like an unknown one: the not-found page. As with every
 * guarded section, it streams inside the layout's Suspense boundary, so the HTTP status is already
 * 200; the page is noindex either way.
 */
export default async function EditPostPage({
  params,
}: PageProps<'/blog/mine/[id]/edit'>) {
  const { id } = await params;
  if (!isPostId(id)) notFound();
  const [result, itineraries] = await Promise.all([
    loadMyPost(id),
    loadMyPublicItineraries(),
  ]);
  if (!result.ok && result.notFound) notFound();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={MY_POSTS_PATH as Route}>
          <ArrowLeft aria-hidden="true" />
          My posts
        </Link>
      </Button>
      {!result.ok ? (
        <ErrorState
          title="This post could not be loaded"
          message={result.reason}
        />
      ) : (
        <>
          <PageHeader
            title="Edit post"
            description={result.data.title}
            actions={
              isPublic(result.data) ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={postPath(id) as Route}>
                    <ExternalLink aria-hidden="true" />
                    View post
                  </Link>
                </Button>
              ) : undefined
            }
          />
          <PostStatusBadges post={result.data} />
          {result.data.isHidden ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
              An admin has hidden this post, so readers cannot open it. You can
              still edit or delete it.
            </p>
          ) : null}
          <PostForm
            key={result.data.updatedAt}
            post={result.data}
            itineraries={itineraries}
          />
          <Separator />
          <PostPhotos post={result.data} />
          <Separator />
          <section aria-labelledby="delete-heading" className="grid gap-2">
            <h2 id="delete-heading" className="text-lg font-semibold">
              Delete this post
            </h2>
            <p className="text-sm text-muted-foreground">
              The post is removed with its comments, likes and photos.
            </p>
            <div>
              <DeletePostButton
                post={result.data}
                goTo={MY_POSTS_PATH}
                size="default"
              />
            </div>
          </section>
        </>
      )}
    </main>
  );
}
