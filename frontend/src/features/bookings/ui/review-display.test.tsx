import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { HotelReview } from '../model/types';
import { ReviewDisplay } from './review-display';

const review: HotelReview = {
  id: 'r1',
  hotelId: 'h1',
  reservationId: 'b1',
  rating: 4,
  text: 'Great view of the Nile.',
  author: { id: 'u1', name: 'Mona Adel' },
  createdAt: '2027-06-01T10:00:00.000Z',
  updatedAt: '2027-06-03T10:00:00.000Z',
  reply: null,
};

describe('ReviewDisplay', () => {
  it('shows the stars, text and updated date', () => {
    render(
      <ReviewDisplay review={review} onEdit={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.getByRole('img', { name: 'Rated 4 out of 5' })).toBeVisible();
    expect(screen.getByText('Great view of the Nile.')).toBeInTheDocument();
    expect(screen.getByText(/Last updated/)).toHaveTextContent(/Jun 3, 2027/);
    expect(screen.getByRole('button', { name: 'Edit review' })).toBeEnabled();
  });

  it('asks before deleting', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    render(
      <ReviewDisplay review={review} onEdit={vi.fn()} onDelete={onDelete} />,
    );

    await user.click(screen.getByRole('button', { name: 'Delete review' }));
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Delete review',
      }),
    );

    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });

  it("HTL-26 shows the hotel's reply to the guest", () => {
    render(
      <ReviewDisplay
        review={{
          ...review,
          reply: {
            text: 'Thank you, Mona!',
            createdAt: '2027-06-04T10:00:00.000Z',
            updatedAt: '2027-06-04T10:00:00.000Z',
          },
        }}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText('Reply from the hotel')).toBeInTheDocument();
    expect(screen.getByText('Thank you, Mona!')).toBeInTheDocument();
  });
});
