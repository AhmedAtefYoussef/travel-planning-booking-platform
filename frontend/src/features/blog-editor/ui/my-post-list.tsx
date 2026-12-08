import { ExternalLink, Heart, MessageSquare, Pencil } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import { isPublic, postDateLabel, type MyPostSummary } from '../model/editor';
import { editPostPath, postPath } from '../model/paths';
import { DeletePostButton } from './delete-post-button';
import { PostStatusBadges } from './post-status-badge';

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
}

/**
 * BLG-03: the author's posts with title, status, date, like count and comment count, and the actions
 * for each: edit (BLG-04), view the public page when readers can see it, and delete (asks first).
 */
export function MyPostList({ posts }: { posts: readonly MyPostSummary[] }) {
  return (
    <ul className="grid gap-3" aria-label="Your posts">
      {posts.map((post) => (
        <li
          key={post.id}
          className="grid gap-3 rounded-xl border bg-card p-4 text-card-foreground sm:grid-cols-[1fr_auto] sm:items-center"
        >
          <div className="grid min-w-0 gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 text-base font-semibold break-words">
                <Link
                  href={editPostPath(post.id) as Route}
                  className="underline-offset-4 hover:underline"
                >
                  {post.title}
                </Link>
              </h2>
              <PostStatusBadges post={post} />
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span>{postDateLabel(post)}</span>
              <span className="inline-flex items-center gap-1">
                <Heart aria-hidden="true" className="size-3.5" />
                {plural(post.likeCount, 'like', 'likes')}
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare aria-hidden="true" className="size-3.5" />
                {plural(post.commentCount, 'comment', 'comments')}
              </span>
            </p>
            {post.tags.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                <span className="sr-only">Tags: </span>
                {post.tags.map((tag) => `#${tag}`).join(' ')}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button asChild variant="outline" size="sm">
              <Link
                href={editPostPath(post.id) as Route}
                aria-label={`Edit post "${post.title}"`}
              >
                <Pencil aria-hidden="true" />
                Edit
              </Link>
            </Button>
            {isPublic(post) ? (
              <Button asChild variant="ghost" size="sm">
                <Link
                  href={postPath(post.id) as Route}
                  aria-label={`View post "${post.title}"`}
                >
                  <ExternalLink aria-hidden="true" />
                  View
                </Link>
              </Button>
            ) : null}
            <DeletePostButton post={post} />
          </div>
        </li>
      ))}
    </ul>
  );
}
