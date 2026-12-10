'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useAuth, withNext } from '@/features/auth';
import { ReportButton } from '@/features/moderation';
import { ROUTES } from '@/shared/config/routes';
import { countLabel } from '../model/format';
import { postPath } from '../model/paths';
import { viewerFrom } from '../model/viewer';
import { CommentsSection } from './comments-section';
import { LikeButton } from './like-button';

/*
 * Client Components placed on the cached ISR post page: the session is read in the browser
 * (useAuth), so no visitor's data ever ends up in the shared HTML (ACC-19). Guests get login links
 * that return to this post (ACC-10).
 */

const linkClass = 'font-medium text-primary underline-offset-4 hover:underline';

function useViewer(postId: string) {
  const { state } = useAuth();
  return {
    viewer: viewerFrom(state),
    loginHref: withNext(ROUTES.login, postPath(postId)),
  };
}

/** The post's footer (BLG-06, GEN-09): Like with the live count and Report for registered users. */
export function PostActions({
  post,
}: {
  post: { id: string; title: string; likeCount: number };
}) {
  const { viewer, loginHref } = useViewer(post.id);
  // No count here: the page's copy can be up to a minute old, and the live count heads the
  // comments section just below.
  const comments = (
    <a href="#comments" className={linkClass}>
      Jump to comments
    </a>
  );
  if (viewer.kind === 'user') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <LikeButton postId={post.id} initialCount={post.likeCount} />
        <ReportButton
          targetType="POST"
          targetId={post.id}
          itemName={`post "${post.title}"`}
        />
        <span className="ml-auto">{comments}</span>
      </div>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span>{countLabel(post.likeCount, 'like', 'likes')}</span>
      {comments}
      {viewer.kind === 'guest' ? (
        <Link href={loginHref as Route} className={linkClass}>
          Log in to like or report this post
        </Link>
      ) : null}
    </p>
  );
}

/** The comments below the post (BLG-05, BLG-07, GEN-09). */
export function PostComments({ postId }: { postId: string }) {
  const { viewer, loginHref } = useViewer(postId);
  return (
    <CommentsSection postId={postId} viewer={viewer} loginHref={loginHref} />
  );
}
