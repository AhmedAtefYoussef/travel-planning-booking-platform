import type { ReactNode } from 'react';
import type { Post } from '../api/posts.server';
import { toParagraphs } from '../model/format';
import { AttachedItineraryCard } from './attached-itinerary-card';
import { PostByline, PostCounts } from './post-card';
import { TagList } from './tag-list';

/**
 * A published post's page content (BLG-02): title, author, date, tags, images, body and counts.
 * `footer` replaces the counts, e.g. with the Like and Report actions (BLG-06, GEN-09).
 * The body is plain text rendered as paragraphs (never as HTML). Images are served by the API under
 * /uploads, which the Next.js rewrite proxies, so their relative URLs work as they are (GEN-08).
 */
export function PostArticle({
  post,
  footer,
}: {
  post: Post;
  footer?: ReactNode;
}) {
  return (
    <article className="grid gap-6">
      <header className="grid gap-3">
        <h1 className="text-3xl leading-tight font-semibold sm:text-4xl">
          {post.title}
        </h1>
        <PostByline post={post} />
        <TagList tags={post.tags} postTitle={post.title} />
      </header>

      {post.images.length > 0 ? (
        <ul
          aria-label="Photos"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {post.images.map((src, index) => (
            <li key={`${index}-${src}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- user uploads served by the API, sizes unknown */}
              <img
                src={src}
                alt={`Photo ${index + 1} of ${post.images.length} for "${post.title}"`}
                loading={index === 0 ? 'eager' : 'lazy'}
                className="aspect-[4/3] w-full rounded-lg border object-cover"
              />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid max-w-prose gap-4 leading-relaxed">
        {toParagraphs(post.body).map((paragraph, index) => (
          <p key={index} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>

      {post.itinerary ? (
        <AttachedItineraryCard itinerary={post.itinerary} />
      ) : null}

      <footer className="border-t pt-4">
        {footer ?? (
          <PostCounts
            likeCount={post.likeCount}
            commentCount={post.commentCount}
          />
        )}
      </footer>
    </article>
  );
}
