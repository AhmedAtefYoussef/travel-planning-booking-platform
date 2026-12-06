import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PostSummary } from '../api/posts.server';
import { blogHref } from '../model/paths';
import { PostCard } from './post-card';
import { PostResults } from './post-results';

const post = (over: Partial<PostSummary> = {}): PostSummary => ({
  id: '64b7f0c2a1b2c3d4e5f60718',
  title: 'A week in Cairo',
  excerpt: 'Pyramids at sunrise, koshary at night...',
  author: { id: '64b7f0c2a1b2c3d4e5f60001', name: 'Malak' },
  tags: ['cairo', 'street food'],
  status: 'PUBLISHED',
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-11-30T10:00:00.000Z',
  likeCount: 1,
  commentCount: 3,
  isHidden: false,
  ...over,
});

const page = (items: PostSummary[], over = {}) => ({
  ok: true as const,
  data: {
    items,
    page: 1,
    limit: 10,
    total: items.length,
    totalPages: 1,
    ...over,
  },
});

const empty = { title: 'No posts yet', description: 'Nothing here.' };

describe('PostCard (BLG-02)', () => {
  it('shows title, author, date, excerpt, tags and counts', () => {
    render(<PostCard post={post()} />);
    expect(
      screen.getByRole('link', { name: 'A week in Cairo' }),
    ).toHaveAttribute('href', '/blog/64b7f0c2a1b2c3d4e5f60718');
    expect(screen.getByText('Malak')).toBeInTheDocument();
    expect(screen.getByText('Dec 1, 2026')).toHaveAttribute(
      'datetime',
      '2026-12-01T10:00:00.000Z',
    );
    expect(screen.getByText(/Pyramids at sunrise/)).toBeInTheDocument();
    const tags = screen.getByRole('list', { name: 'Tags' });
    expect(within(tags).getByText('#street food')).toBeInTheDocument();
    // Tags are labels until tag pages exist (BLG-08, next PR).
    expect(within(tags).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('1 like')).toBeInTheDocument();
    expect(screen.getByText('3 comments')).toBeInTheDocument();
  });
});

describe('PostResults states (GEN-04, GEN-05, GEN-16)', () => {
  const hrefFor = blogHref;

  it('lists the posts with the total and pagination', () => {
    render(
      <PostResults
        result={page([post()], { total: 11, totalPages: 2 })}
        hrefFor={hrefFor}
        empty={empty}
        errorTitle="Failed"
      />,
    );
    expect(screen.getByText('11 posts')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /2/ })).toHaveAttribute(
      'href',
      '/blog?page=2',
    );
  });

  it('shows the friendly empty state when nothing matches', () => {
    render(
      <PostResults
        result={page([])}
        hrefFor={hrefFor}
        empty={{ title: 'No results', description: 'No posts match.' }}
        errorTitle="Failed"
      />,
    );
    expect(screen.getByText('No results')).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('offers the first page when the page is past the end', () => {
    render(
      <PostResults
        result={page([], { page: 5, total: 12, totalPages: 2 })}
        hrefFor={hrefFor}
        empty={empty}
        errorTitle="Failed"
      />,
    );
    expect(
      screen.getByRole('link', { name: 'Go to the first page' }),
    ).toHaveAttribute('href', '/blog');
  });

  it("shows the API's own message when the list cannot load", () => {
    render(
      <PostResults
        result={{ ok: false, reason: 'page must not be less than 1' }}
        hrefFor={hrefFor}
        empty={empty}
        errorTitle="Posts could not be loaded"
      />,
    );
    expect(screen.getByText('Posts could not be loaded')).toBeInTheDocument();
    expect(
      screen.getByText('page must not be less than 1'),
    ).toBeInTheDocument();
  });
});
