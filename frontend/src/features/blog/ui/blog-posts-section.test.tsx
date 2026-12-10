import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';

const listPosts = vi.hoisted(() => vi.fn());
vi.mock('../api/posts.server', () => ({ listPosts }));
vi.mock('./post-results', () => ({
  PostResults: ({ result }: { result: { total: number } }) => (
    <p>{result.total} posts</p>
  ),
}));

import { BlogPostsSection } from './blog-posts-section';

describe('Blog listing states (GEN-04)', () => {
  it('shows an inline error with a Try again link that keeps the page and keyword', async () => {
    listPosts.mockRejectedValue(
      new ApiError({
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
        message: 'The service is busy.',
        fieldErrors: {},
      }),
    );
    render(await BlogPostsSection({ page: 2, q: 'cairo' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/blog?q=cairo&page=2',
    );
  });

  it('shows the posts when the load works', async () => {
    listPosts.mockResolvedValue({ items: [], total: 3 });
    render(await BlogPostsSection({ page: 1 }));
    expect(screen.getByText('3 posts')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
