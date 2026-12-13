import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Post } from '../api/posts.server';
import { PostArticle } from './post-article';

const post = (over: Partial<Post> = {}): Post => ({
  id: '64b7f0c2a1b2c3d4e5f60718',
  title: 'A week in Cairo',
  excerpt: 'Pyramids at sunrise...',
  body: 'Day one.\n\nDay two.',
  author: { id: '64b7f0c2a1b2c3d4e5f60001', name: 'Malak' },
  tags: ['cairo'],
  images: [],
  status: 'PUBLISHED',
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  likeCount: 2,
  commentCount: 0,
  likedByMe: false,
  isHidden: false,
  itinerary: null,
  ...over,
});

describe('PostArticle (BLG-02)', () => {
  it('shows the title, byline, tags, paragraphs and counts', () => {
    render(<PostArticle post={post()} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'A week in Cairo' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Malak')).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('list', { name: 'Tags for A week in Cairo' }),
      ).getByText('#cairo'),
    ).toBeInTheDocument();
    expect(screen.getByText('Day one.')).toBeInTheDocument();
    expect(screen.getByText('Day two.')).toBeInTheDocument();
    expect(screen.getByText('2 likes')).toBeInTheDocument();
  });

  it('renders an HTML-looking body as literal text, never as markup', () => {
    const { container } = render(
      <PostArticle
        post={post({ body: '<img src=x onerror="alert(1)"><b>bold</b>' })}
      />,
    );
    expect(
      screen.getByText('<img src=x onerror="alert(1)"><b>bold</b>'),
    ).toBeInTheDocument();
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows each photo with its source and descriptive alt text', () => {
    render(
      <PostArticle
        post={post({
          images: ['/uploads/posts/a.jpg', '/uploads/posts/a.jpg'],
        })}
      />,
    );
    const photos = within(
      screen.getByRole('list', { name: 'Photos' }),
    ).getAllByRole('img');
    expect(photos).toHaveLength(2);
    expect(photos[0]).toHaveAttribute('src', '/uploads/posts/a.jpg');
    expect(photos[0]).toHaveAttribute(
      'alt',
      'Photo 1 of 2 for "A week in Cairo"',
    );
    expect(photos[1]).toHaveAttribute(
      'alt',
      'Photo 2 of 2 for "A week in Cairo"',
    );
  });

  it('shows no photo gallery when the post has no images', () => {
    render(<PostArticle post={post()} />);
    expect(
      screen.queryByRole('list', { name: 'Photos' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('PostArticle: the attached itinerary (BLG-13)', () => {
  it('links to the public itinerary between the text and the footer', () => {
    render(
      <PostArticle
        post={post({
          itinerary: {
            id: '64b7f0c2a1b2c3d4e5f60aa1',
            title: 'Four days in Cairo',
          },
        })}
        footer={<p>Likes</p>}
      />,
    );
    const card = screen.getByRole('region', {
      name: 'The itinerary behind this post',
    });
    expect(
      within(card).getByRole('link', { name: 'Four days in Cairo' }),
    ).toHaveAttribute('href', '/itineraries/64b7f0c2a1b2c3d4e5f60aa1');
    const lastParagraph = screen.getByText('Day two.');
    const footer = screen.getByText('Likes');
    expect(
      lastParagraph.compareDocumentPosition(card) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      card.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows nothing when no public itinerary is attached', () => {
    render(<PostArticle post={post()} />);
    expect(
      screen.queryByRole('region', { name: 'The itinerary behind this post' }),
    ).toBeNull();
  });
});
