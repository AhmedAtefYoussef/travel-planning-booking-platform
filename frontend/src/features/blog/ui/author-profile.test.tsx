import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AuthorPage } from '../api/posts.server';
import { AuthorProfile } from './author-profile';
import { PostSearchForm } from './post-search-form';

const ID = '64b7f0c2a1b2c3d4e5f60001';

const post = (n: number) => ({
  id: `64b7f0c2a1b2c3d4e5f6070${n}`,
  title: `Post ${n}`,
  excerpt: 'Excerpt',
  author: { id: ID, name: 'Malak Hussein' },
  tags: [],
  status: 'PUBLISHED' as const,
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  isHidden: false,
  itinerary: null,
});

const page = <T,>(items: T[], over = {}) => ({
  items,
  page: 1,
  limit: 10,
  total: items.length,
  totalPages: 1,
  ...over,
});

const author = (over: Partial<AuthorPage> = {}): AuthorPage => ({
  id: ID,
  name: 'Malak Hussein',
  joinedAt: '2026-10-01T09:00:00.000Z',
  posts: page([post(1), post(2)]),
  itineraries: page([
    {
      id: '64b7f0c2a1b2c3d4e5f60999',
      title: 'Spring in Egypt and France',
      countries: ['EG', 'FR'],
      startDate: '2027-03-01',
      days: 6,
    },
  ]),
  ...over,
});

describe('AuthorProfile (BLG-12)', () => {
  it('shows the name, join date, posts and public itineraries', () => {
    render(<AuthorProfile author={author()} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Malak Hussein' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Member since Oct 1, 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Post 1' })).toHaveAttribute(
      'href',
      '/blog/64b7f0c2a1b2c3d4e5f60701',
    );
    const trip = screen.getByRole('link', {
      name: 'Spring in Egypt and France',
    });
    expect(trip).toHaveAttribute(
      'href',
      '/itineraries/64b7f0c2a1b2c3d4e5f60999',
    );
    expect(screen.getByText(/6 days/)).toBeInTheDocument();
    expect(screen.getByText(/EG, FR/)).toBeInTheDocument();
  });

  it('shows friendly empty states for an author with nothing public', () => {
    render(
      <AuthorProfile
        author={author({ posts: page([]), itineraries: page([]) })}
      />,
    );
    expect(screen.getByText('No posts yet')).toBeInTheDocument();
    expect(screen.getByText('No public itineraries')).toBeInTheDocument();
  });

  it('pages each list on its own param and keeps the other list where it was', () => {
    render(
      <AuthorProfile
        author={author({
          posts: page([post(1)], { page: 2, totalPages: 3, total: 21 }),
          itineraries: page([], {
            page: 2,
            totalPages: 2,
            total: 11,
          }),
        })}
      />,
    );
    const posts = screen.getByRole('navigation', { name: 'Posts pagination' });
    expect(within(posts).getByRole('link', { name: 'Page 3' })).toHaveAttribute(
      'href',
      `/authors/${ID}?page=3&itinerariesPage=2`,
    );
  });
});

describe('PostSearchForm (BLG-09)', () => {
  it('is a search landmark that submits the keyword to /blog', () => {
    render(<PostSearchForm />);
    const form = screen.getByRole('search');
    expect(form).toHaveAttribute('action', '/blog');
    expect(form).toHaveAttribute('method', 'get');
    expect(screen.getByLabelText('Search posts')).toHaveAttribute('name', 'q');
    expect(
      screen.queryByRole('link', { name: 'Clear search' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the current keyword and offers to clear it', () => {
    render(<PostSearchForm q="cairo" />);
    expect(screen.getByLabelText('Search posts')).toHaveValue('cairo');
    expect(screen.getByRole('link', { name: 'Clear search' })).toHaveAttribute(
      'href',
      '/blog',
    );
  });
});
