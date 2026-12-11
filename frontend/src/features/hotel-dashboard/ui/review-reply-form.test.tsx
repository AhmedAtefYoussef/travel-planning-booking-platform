import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { ReviewReplyForm } from './review-reply-form';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const replyToReview = vi.fn();
const removeReviewReply = vi.fn();
vi.mock('../api/mutations', () => ({
  replyToReview: (...a: unknown[]) => replyToReview(...a),
  removeReviewReply: (...a: unknown[]) => removeReviewReply(...a),
}));

beforeEach(() => vi.clearAllMocks());

const write = (text: string) =>
  fireEvent.change(screen.getByLabelText('Reply to Mona Adel'), {
    target: { value: text },
  });

describe('ReviewReplyForm (HTL-26)', () => {
  it('refuses an empty reply before sending', async () => {
    render(
      <ReviewReplyForm reviewId="r1" authorName="Mona Adel" reply={null} />,
    );
    write('   ');
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(await screen.findByText('Write a reply first.')).toBeInTheDocument();
    expect(replyToReview).not.toHaveBeenCalled();
  });

  it('posts the trimmed reply and refreshes the page', async () => {
    replyToReview.mockResolvedValue({ reply: { text: 'Thank you!' } });
    render(
      <ReviewReplyForm reviewId="r1" authorName="Mona Adel" reply={null} />,
    );
    write('  Thank you!  ');
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    await waitFor(() =>
      expect(replyToReview).toHaveBeenCalledWith('r1', 'Thank you!'),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("puts the API's field error on the text box (GEN-02)", async () => {
    replyToReview.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Invalid input',
        fieldErrors: { text: 'text must not be empty' },
      }),
    );
    render(
      <ReviewReplyForm reviewId="r1" authorName="Mona Adel" reply={null} />,
    );
    write('Hi');
    fireEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(
      await screen.findByText('text must not be empty'),
    ).toBeInTheDocument();
  });

  it('shows an existing reply with Edit, and edits it in place', async () => {
    replyToReview.mockResolvedValue({ reply: { text: 'Updated' } });
    render(
      <ReviewReplyForm
        reviewId="r1"
        authorName="Mona Adel"
        reply={{ text: 'Old reply' }}
      />,
    );
    expect(screen.getByText('Old reply')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit reply' }));
    const box = screen.getByLabelText('Edit your reply');
    expect(box).toHaveValue('Old reply');
    fireEvent.change(box, { target: { value: 'Updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save reply' }));
    await waitFor(() =>
      expect(replyToReview).toHaveBeenCalledWith('r1', 'Updated'),
    );
  });

  it('asks before removing the reply (GEN-03)', async () => {
    removeReviewReply.mockResolvedValue(undefined);
    render(
      <ReviewReplyForm
        reviewId="r1"
        authorName="Mona Adel"
        reply={{ text: 'Old reply' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove reply' }));
    expect(removeReviewReply).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Remove reply',
        hidden: false,
      }),
    );
    await waitFor(() => expect(removeReviewReply).toHaveBeenCalledWith('r1'));
  });
});
