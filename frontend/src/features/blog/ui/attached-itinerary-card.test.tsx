import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Post } from '../api/posts.server';
import { itineraryMeta } from '../model/format';
import { AttachedItineraryCard } from './attached-itinerary-card';
import { PostArticle } from './post-article';

const itinerary = {
  id: '64b7f0c2a1b2c3d4e5f60aaa',
  title: 'Egypt in a week',
  dayCount: 7,
  countries: ['EG', 'JO'],
};
const post = (over: Partial<Post> = {}): Post => ({
  id: '64b7f0c2a1b2c3d4e5f60718',
  title: 'A week in Cairo',
  excerpt: 'Pyramids at sunrise...',
  body: 'Day one.',
  author: { id: '64b7f0c2a1b2c3d4e5f60001', name: 'Malak' },
  tags: [],
  images: [],
  status: 'PUBLISHED',
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  isHidden: false,
  itinerary: null,
  ...over,
});

describe('AttachedItineraryCard (BLG-13)', () => {
  it('links to the public itinerary page and shows its length and countries', () => {
    render(<AttachedItineraryCard itinerary={itinerary} />);
    expect(
      screen.getByRole('link', { name: 'Egypt in a week' }),
    ).toHaveAttribute('href', `/itineraries/${itinerary.id}`);
    expect(screen.getByText('7 days · Egypt, Jordan')).toBeInTheDocument();
  });

  it('is shown on the post page only when the API sent an itinerary', () => {
    const { rerender } = render(<PostArticle post={post()} />);
    expect(screen.queryByText('Itinerary from this trip')).toBeNull();
    rerender(<PostArticle post={post({ itinerary })} />);
    expect(screen.getByText('Itinerary from this trip')).toBeInTheDocument();
  });
});

describe('itineraryMeta (BLG-13)', () => {
  it('uses singular for one day and survives an unknown code', () => {
    expect(itineraryMeta(1, ['EG'])).toBe('1 day · Egypt');
    expect(itineraryMeta(2, [])).toBe('2 days');
    expect(itineraryMeta(2, ['not-a-code'])).toContain('2 days');
  });
});
