import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { LikeButton } from './like-button';

const toast = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock('sonner', () => ({ toast }));
const api = vi.hoisted(() => ({
  likePost: vi.fn(),
  unlikePost: vi.fn(),
  getLikeCount: vi.fn(),
}));
vi.mock('../api/interactions-api', () => api);

const button = () => screen.getByRole('button', { name: /Like/ });

describe('LikeButton (BLG-06)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getLikeCount.mockRejectedValue(new Error('offline'));
  });

  it('replaces the cached count with the live one', async () => {
    api.getLikeCount.mockResolvedValue(7);
    render(<LikeButton postId="p1" initialCount={5} />);
    expect(button()).toHaveTextContent('5 likes');
    await waitFor(() => expect(button()).toHaveTextContent('7 likes'));
    expect(api.getLikeCount).toHaveBeenCalledWith('p1');
  });

  it('likes, then removes the like, showing the count from the API', async () => {
    api.likePost.mockResolvedValue({ postId: 'p1', liked: true, likeCount: 4 });
    api.unlikePost.mockResolvedValue({
      postId: 'p1',
      liked: false,
      likeCount: 3,
    });
    render(<LikeButton postId="p1" initialCount={3} />);
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    expect(button()).toHaveTextContent('3 likes');

    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(button()).toHaveTextContent('4 likes');

    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'false'),
    );
    expect(button()).toHaveTextContent('3 likes');
    expect(api.unlikePost).toHaveBeenCalledWith('p1');
  });

  it('turns pressed without changing the count when the post was already liked', async () => {
    api.likePost.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'ALREADY_LIKED',
        message: 'Already liked',
      }),
    );
    render(<LikeButton postId="p1" initialCount={1} />);
    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(button()).toHaveTextContent('1 like');
    expect(toast.info).toHaveBeenCalledWith('You already like this post.');
  });

  it('turns unpressed when the like was already gone', async () => {
    api.likePost.mockRejectedValue(
      new ApiError({ status: 409, code: 'ALREADY_LIKED', message: 'x' }),
    );
    api.unlikePost.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'x' }),
    );
    render(<LikeButton postId="p1" initialCount={1} />);
    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'true'),
    );
    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'false'),
    );
  });

  it('keeps its state and explains other failures', async () => {
    api.likePost.mockRejectedValue(
      new ApiError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'You seem to be offline.',
      }),
    );
    render(<LikeButton postId="p1" initialCount={2} />);
    fireEvent.click(button());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('You seem to be offline.'),
    );
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    expect(button()).not.toBeDisabled();
  });
});
