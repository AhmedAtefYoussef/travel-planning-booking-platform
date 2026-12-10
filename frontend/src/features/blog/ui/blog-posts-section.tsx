import type { Route } from 'next';
import { unstable_rethrow } from 'next/navigation';
import Link from 'next/link';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { ErrorState } from '@/shared/ui/error-state';
import { listPosts } from '../api/posts.server';
import { blogHref } from '../model/paths';
import { PostResults } from './post-results';

/**
 * The blog listing's data section (BLG-02, BLG-09): reads one page of posts and shows its states
 * (GEN-04). A failed read renders an inline error with a "Try again" link, so the header and search
 * box above stay usable and the user keeps their keyword and page (GEN-16). Render inside <Suspense>.
 */
export async function BlogPostsSection({
  page,
  q,
}: {
  page: number;
  q?: string;
}) {
  let result;
  try {
    result = await listPosts(page, q);
  } catch (error) {
    // Framework control-flow errors (not found, redirects, dynamic bail-outs) must keep propagating.
    unstable_rethrow(error);
    const { title, message } = describeApiError(error);
    return (
      <ErrorState
        title={title}
        message={message}
        action={
          <Button asChild variant="outline">
            <Link href={blogHref(page, q) as Route}>Try again</Link>
          </Button>
        }
      />
    );
  }
  return (
    <PostResults
      result={result}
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
