import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HotelReviews as Reviews } from '../api/details.server';
import { HotelReviews } from './hotel-reviews';

const auth = vi.hoisted(() => ({ state: { status: 'guest' } as unknown }));
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({ state: auth.state }),
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/hotels/h' }));

const review = (n: number, rating: number) => ({
  id: `r${n}`,
  hotelId: 'h',
  reservationId: `b${n}`,
  rating,
  text: `Review ${n}`,
  author: { id: `u${n}`, name: n === 2 ? 'Deleted user' : `Guest ${n}` },
  reply: null as null | {
    text: string;
    repliedAt: string;
    moderatorId: string;
  },
  createdAt: '2028-03-20T10:00:00.000Z',
  updatedAt: '2028-03-20T10:00:00.000Z',
});

const reviews = (over: Partial<Reviews>): Reviews => ({
  ratingAvg: 4.5,
  ratingCount: 12,
  items: [review(1, 5), review(2, 4)],
  page: 1,
  limit: 10,
  total: 12,
  totalPages: 2,
  ...over,
});

const hrefFor = (p: number) => `/hotels/h?reviews=${p}`;

describe('HotelReviews (HTL-24, GEN-05)', () => {
  it('shows the rating summary and each review with its author and stars', () => {
    render(<HotelReviews reviews={reviews({})} hrefFor={hrefFor} />);
    expect(screen.getByText(/from 12 reviews/)).toHaveTextContent('4.5');
    expect(screen.getByText('Guest 1')).toBeInTheDocument();
    expect(screen.getByText('Deleted user')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Rated 4 out of 5' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('March 2028')).toHaveLength(2);
  });

  it('HTL-26 shows the hotel reply under its review, and nothing under the others', () => {
    render(
      <HotelReviews
        reviews={reviews({
          items: [
            {
              ...review(1, 5),
              reply: {
                text: 'Thank you for staying with us!',
                repliedAt: '2028-03-21T10:00:00.000Z',
                moderatorId: 'm1',
              },
            },
            review(2, 4),
          ],
        })}
        hrefFor={hrefFor}
      />,
    );
    expect(screen.getAllByText(/reply from the hotel/i)).toHaveLength(1);
    expect(
      screen.getByText('Thank you for staying with us!'),
    ).toBeInTheDocument();
  });

  it('pages through reviews 10 at a time', () => {
    render(<HotelReviews reviews={reviews({})} hrefFor={hrefFor} />);
    expect(screen.getByRole('link', { name: /next/i })).toHaveAttribute(
      'href',
      '/hotels/h?reviews=2',
    );
  });

  it('says so when there are no reviews yet', () => {
    render(
      <HotelReviews
        reviews={reviews({
          ratingAvg: 0,
          ratingCount: 0,
          items: [],
          total: 0,
          totalPages: 0,
        })}
        hrefFor={hrefFor}
      />,
    );
    expect(screen.getByText('No reviews yet')).toBeInTheDocument();
  });

  it('says a page past the end is past the end', () => {
    render(
      <HotelReviews
        reviews={reviews({ items: [], page: 9 })}
        hrefFor={hrefFor}
      />,
    );
    expect(
      screen.getByText('This page is past the end of the reviews'),
    ).toBeInTheDocument();
  });
});

describe('HotelReviews empty state (HTL-24, GEN-04)', () => {
  it('links a page past the end back to the first page', () => {
    render(
      <HotelReviews
        reviews={reviews({ items: [], page: 9 })}
        hrefFor={hrefFor}
      />,
    );
    expect(
      screen.getByRole('link', { name: 'Go to the first page' }),
    ).toHaveAttribute('href', '/hotels/h?reviews=1');
  });

  it('lets a signed-in guest report reviews but not their own (GEN-09)', () => {
    auth.state = { status: 'authenticated', user: { id: 'u1', role: 'USER' } };
    render(<HotelReviews reviews={reviews({})} hrefFor={hrefFor} />);
    expect(
      screen.queryByRole('button', { name: 'Report review by Guest 1' }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Report review by Deleted user' }),
    ).toBeInTheDocument();
  });

  it('sends visitors who are not signed in to log in to report (GEN-09, ACC-10)', () => {
    auth.state = { status: 'guest' };
    render(<HotelReviews reviews={reviews({})} hrefFor={hrefFor} />);
    expect(
      screen.getAllByRole('link', { name: /Log in to report review by/ }),
    ).toHaveLength(2);
  });
});
