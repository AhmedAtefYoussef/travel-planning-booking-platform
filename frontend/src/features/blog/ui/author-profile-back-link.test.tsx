import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AuthorPage } from '../api/posts.server';
import { AuthorProfile } from './author-profile';

const empty = { items: [], page: 1, limit: 10, total: 0, totalPages: 0 };

describe('AuthorProfile back link (GEN-14)', () => {
  it('links back to the blog', () => {
    const author = {
      id: '64b7f0c2a1b2c3d4e5f60001',
      name: 'Malak Hussein',
      joinedAt: '2026-10-01T09:00:00.000Z',
      posts: empty,
      itineraries: empty,
    } as unknown as AuthorPage;
    render(<AuthorProfile author={author} />);
    expect(
      screen.getByRole('link', { name: /back to the blog/i }),
    ).toHaveAttribute('href', '/blog');
  });
});
