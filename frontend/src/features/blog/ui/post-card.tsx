import { Heart, MessageSquare } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { PostSummary } from '../api/posts.server';
import { countLabel, formatPostDate } from '../model/format';
import { postPath } from '../model/paths';
import { TagList } from './tag-list';

/** Engagement counts shown on cards and on the post page (BLG-02, BLG-06). */
export function PostCounts({
  likeCount,
  commentCount,
}: Pick<PostSummary, 'likeCount' | 'commentCount'>) {
  return (
    <p className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Heart aria-hidden="true" className="size-4" />
        {countLabel(likeCount, 'like', 'likes')}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <MessageSquare aria-hidden="true" className="size-4" />
        {countLabel(commentCount, 'comment', 'comments')}
      </span>
    </p>
  );
}

/** Author and publication date, used on cards and on the post page. */
export function PostByline({
  post,
}: {
  post: Pick<PostSummary, 'author' | 'publishedAt' | 'createdAt'>;
}) {
  const date = post.publishedAt ?? post.createdAt;
  return (
    <p className="text-sm text-muted-foreground">
      By <span className="font-medium text-foreground">{post.author.name}</span>{' '}
      · <time dateTime={date}>{formatPostDate(date)}</time>
    </p>
  );
}

/**
 * One listing result (BLG-02): title, author, date, excerpt, tags and counts. The whole title is the
 * link, so the card has one clear target for keyboard users.
 */
export function PostCard({ post }: { post: PostSummary }) {
  return (
    <article className="grid gap-3 rounded-xl border bg-card p-5 text-card-foreground">
      <div className="grid gap-1">
        <h2 className="text-lg leading-snug font-semibold">
          <Link
            href={postPath(post.id) as Route}
            className="rounded-sm hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {post.title}
          </Link>
        </h2>
        <PostByline post={post} />
      </div>
      <p className="text-muted-foreground">{post.excerpt}</p>
      <TagList tags={post.tags} />
      <PostCounts likeCount={post.likeCount} commentCount={post.commentCount} />
    </article>
  );
}

/** A page of results as a list, so screen readers announce how many posts there are. */
export function PostList({ posts }: { posts: readonly PostSummary[] }) {
  return (
    <ul className="grid gap-4">
      {posts.map((post) => (
        <li key={post.id}>
          <PostCard post={post} />
        </li>
      ))}
    </ul>
  );
}
