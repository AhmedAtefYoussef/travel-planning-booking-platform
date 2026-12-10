import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { ReviewsList } from './reviews-list';
import { ReviewReply } from './review-reply';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const replyToReview = vi.fn();
const editReviewReply = vi.fn();
const deleteReviewReply = vi.fn();
vi.mock('../api/mutations', () => ({
  replyToReview: (...a: unknown[]) => replyToReview(...a),
  editReviewReply: (...a: unknown[]) => editReviewReply(...a),
  deleteReviewReply: (...a: unknown[]) => deleteReviewReply(...a),
}));

const review = (reply: unknown = null) => ({
  id: 'r1',
  hotelId: 'h1',
  reservationId: 'b1',
  rating: 4,
  text: 'Lovely stay',
  author: { id: 'u1', name: 'Mona Adel' },
  reply: reply as null,
  createdAt: '2028-03-20T10:00:00.000Z',
  updatedAt: '2028-03-20T10:00:00.000Z',
});
const REPLY = {
  text: 'Thank you!',
  repliedAt: '2028-03-21T10:00:00.000Z',
  moderatorId: 'm1',
};

beforeEach(() => vi.clearAllMocks());

describe('ReviewReply (HTL-26)', () => {
  it('HTL-26 sends a trimmed reply and refreshes the page', async () => {
    replyToReview.mockResolvedValue({});
    render(<ReviewReply review={review()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    fireEvent.change(screen.getByLabelText(/your reply/i), {
      target: { value: '  Thank you!  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    await waitFor(() =>
      expect(replyToReview).toHaveBeenCalledWith('r1', { text: 'Thank you!' }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it('HTL-26 refuses an empty or too long reply before sending', async () => {
    render(<ReviewReply review={review()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(await screen.findByText('Write a reply.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/your reply/i), {
      target: { value: 'x'.repeat(1001) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(
      await screen.findByText('A reply is at most 1000 characters.'),
    ).toBeInTheDocument();
    expect(replyToReview).not.toHaveBeenCalled();
  });

  it('HTL-26 shows the API refusal when the review was answered meanwhile', async () => {
    replyToReview.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'REVIEW_ALREADY_REPLIED',
        message: 'This review already has a reply',
        fieldErrors: {},
      }),
    );
    render(<ReviewReply review={review()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    fireEvent.change(screen.getByLabelText(/your reply/i), {
      target: { value: 'Hello' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /already has a reply/i,
    );
  });

  it('HTL-26 edits an existing reply, starting from its text', async () => {
    editReviewReply.mockResolvedValue({});
    render(<ReviewReply review={review(REPLY)} />);
    expect(screen.getByText('Thank you!')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reply' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit reply' }));
    const box = screen.getByLabelText(/your reply/i);
    expect(box).toHaveValue('Thank you!');
    fireEvent.change(box, { target: { value: 'Thanks again!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save reply' }));
    await waitFor(() =>
      expect(editReviewReply).toHaveBeenCalledWith('r1', {
        text: 'Thanks again!',
      }),
    );
  });

  it('HTL-26 asks before deleting the reply', async () => {
    deleteReviewReply.mockResolvedValue(undefined);
    render(<ReviewReply review={review(REPLY)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete reply' }));
    expect(deleteReviewReply).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('alertdialog', { name: /delete your reply/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete reply' }));
    await waitFor(() => expect(deleteReviewReply).toHaveBeenCalledWith('r1'));
    expect(refresh).toHaveBeenCalled();
  });
});

describe('ReviewsList (HTL-26)', () => {
  const page = (items: ReturnType<typeof review>[]) => ({
    items,
    page: 1,
    limit: 10,
    total: items.length,
    totalPages: 1,
    ratingAvg: 4,
    ratingCount: items.length,
  });

  it('HTL-26 lists each review with its reply control', () => {
    render(
      <ReviewsList
        reviews={page([review(), { ...review(REPLY), id: 'r2' }])}
        hrefFor={(p) => `/x?page=${p}`}
      />,
    );
    expect(screen.getAllByText('Mona Adel')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Reply' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Edit reply' })).toHaveLength(
      1,
    );
  });

  it('HTL-26 says so when the hotel has no reviews yet', () => {
    render(<ReviewsList reviews={page([])} hrefFor={() => '/x'} />);
    expect(screen.getByText('No reviews yet')).toBeInTheDocument();
  });
});
