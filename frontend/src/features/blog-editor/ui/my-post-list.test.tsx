import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { push, refresh, toast, deletePost, refreshPublicPost } = vi.hoisted(
  () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    toast: { success: vi.fn() },
    deletePost: vi.fn(),
    refreshPublicPost: vi.fn(),
  }),
);
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('../api/editor-api', () => ({ deletePost }));
vi.mock('../api/refresh-post.action', () => ({ refreshPublicPost }));

import { ApiError } from '@/shared/api/errors';
import type { MyPostSummary } from '../model/editor';
import { DeletePostButton } from './delete-post-button';
import { MyPostList } from './my-post-list';

const summary = (over: Partial<MyPostSummary>): MyPostSummary => ({
  id: '64b7f0c2a1b2c3d4e5f60718',
  title: 'A week in Cairo',
  excerpt: 'Day one.',
  author: { id: '64b7f0c2a1b2c3d4e5f60001', name: 'Malak' },
  tags: [],
  status: 'PUBLISHED',
  publishedAt: '2026-12-08T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  likeCount: 1,
  commentCount: 2,
  likedByMe: false,
  isHidden: false,
  itinerary: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  refreshPublicPost.mockResolvedValue(undefined);
});

describe('MyPostList (BLG-03)', () => {
  it('shows title, status, date, likes, comments and tags for each post', () => {
    render(
      <MyPostList
        posts={[
          summary({ tags: ['egypt', 'food'] }),
          summary({
            id: '64b7f0c2a1b2c3d4e5f60719',
            title: 'Alexandria notes',
            status: 'DRAFT',
            publishedAt: null,
            likeCount: 0,
            commentCount: 0,
          }),
        ]}
      />,
    );
    const [published, draft] = screen.getAllByRole('listitem');
    expect(within(published).getByText('Published')).toBeInTheDocument();
    expect(
      within(published).getByText('Published Dec 8, 2026'),
    ).toBeInTheDocument();
    expect(within(published).getByText('1 like')).toBeInTheDocument();
    expect(within(published).getByText('2 comments')).toBeInTheDocument();
    expect(within(published).getByText('#egypt #food')).toBeInTheDocument();
    expect(within(draft).getByText('Draft')).toBeInTheDocument();
    expect(within(draft).getByText('Started Dec 1, 2026')).toBeInTheDocument();
    expect(within(draft).getByText('0 likes')).toBeInTheDocument();
  });

  it('links each post to its editor, and to its public page only when readers can see it', () => {
    render(
      <MyPostList
        posts={[
          summary({}),
          summary({
            id: '64b7f0c2a1b2c3d4e5f60719',
            title: 'Draft',
            status: 'DRAFT',
          }),
          summary({
            id: '64b7f0c2a1b2c3d4e5f60720',
            title: 'Hidden',
            isHidden: true,
          }),
        ]}
      />,
    );
    expect(
      screen.getByRole('link', { name: 'Edit post "A week in Cairo"' }),
    ).toHaveAttribute('href', '/blog/mine/64b7f0c2a1b2c3d4e5f60718/edit');
    expect(
      screen.getByRole('link', { name: 'View post "A week in Cairo"' }),
    ).toHaveAttribute('href', '/blog/64b7f0c2a1b2c3d4e5f60718');
    expect(
      screen.queryByRole('link', { name: 'View post "Draft"' }),
    ).toBeNull();
    expect(
      screen.queryByRole('link', { name: 'View post "Hidden"' }),
    ).toBeNull();
    expect(screen.getByText('Hidden by an admin')).toBeInTheDocument();
  });
});

describe('DeletePostButton (BLG-04, GEN-03)', () => {
  const post = { id: '64b7f0c2a1b2c3d4e5f60718', title: 'A week in Cairo' };

  it('deletes only after confirming, then refreshes the list', async () => {
    deletePost.mockResolvedValue(undefined);
    render(<DeletePostButton post={post} />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Delete post "A week in Cairo"' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText(/comments, likes and photos/),
    ).toBeInTheDocument();
    expect(deletePost).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete post' }),
    );
    await waitFor(() => expect(deletePost).toHaveBeenCalledWith(post.id));
    expect(refreshPublicPost).toHaveBeenCalledWith(post.id);
    expect(toast.success).toHaveBeenCalledWith('Post deleted.');
    expect(refresh).toHaveBeenCalled();
  });

  it('goes to the given page after deleting from the editor', async () => {
    deletePost.mockResolvedValue(undefined);
    render(<DeletePostButton post={post} goTo="/blog/mine" />);
    await userEvent.click(
      screen.getByRole('button', { name: /Delete post "/ }),
    );
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete post',
      }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith('/blog/mine'));
  });

  it('keeps the dialog open with the reason when the delete fails', async () => {
    deletePost.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Post not found',
      }),
    );
    render(<DeletePostButton post={post} />);
    await userEvent.click(
      screen.getByRole('button', { name: /Delete post "/ }),
    );
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete post' }),
    );
    expect(
      await within(dialog).findByText(/may have been removed/),
    ).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
