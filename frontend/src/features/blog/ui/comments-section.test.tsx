import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { Comment } from '../model/interactions';
import type { Viewer } from '../model/viewer';
import { CommentsSection } from './comments-section';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
const api = vi.hoisted(() => ({
  listComments: vi.fn(),
  addComment: vi.fn(),
  updateComment: vi.fn(),
  deleteComment: vi.fn(),
  reportContent: vi.fn(),
}));
vi.mock('../api/interactions-api', () => api);

const comment = (
  id: string,
  author: string,
  day: number,
  body = `Comment ${id}`,
): Comment => ({
  id,
  postId: 'p1',
  author: { id: author, name: author === 'me' ? 'Malak' : 'Omar' },
  body,
  createdAt: `2026-12-0${day}T10:00:00Z`,
  updatedAt: `2026-12-0${day}T10:00:00Z`,
});
const page = (
  items: Comment[],
  p = 1,
  totalPages = 1,
  total = items.length,
) => ({
  items,
  page: p,
  limit: 10,
  total,
  totalPages,
});
const me: Viewer = { kind: 'user', id: 'me' };

function renderSection(viewer: Viewer = me) {
  render(
    <CommentsSection
      postId="p1"
      viewer={viewer}
      loginHref="/login?next=%2Fblog%2Fp1"
    />,
  );
}
const list = () =>
  screen.findByRole('list', { name: 'Comments, oldest first' });

describe('CommentsSection (BLG-05, BLG-07, GEN-09)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists comments oldest first with their count', async () => {
    api.listComments.mockResolvedValue(
      page([comment('b', 'omar', 2), comment('a', 'me', 1)]),
    );
    renderSection();
    const items = within(await list()).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Comment a');
    expect(items[1]).toHaveTextContent('Comment b');
    expect(
      screen.getByRole('heading', { name: '2 comments' }),
    ).toBeInTheDocument();
    expect(api.listComments).toHaveBeenCalledWith('p1', 1);
  });

  it('gives guests a login link that comes back, and no form', async () => {
    api.listComments.mockResolvedValue(page([comment('a', 'omar', 1)]));
    renderSection({ kind: 'guest' });
    await list();
    expect(
      screen.getByRole('link', { name: 'Log in to comment' }),
    ).toHaveAttribute('href', '/login?next=%2Fblog%2Fp1');
    expect(screen.queryByLabelText('Add a comment')).toBeNull();
    expect(screen.queryByRole('button', { name: /Report/ })).toBeNull();
  });

  it('offers nothing to admins and providers, who may only read', async () => {
    api.listComments.mockResolvedValue(page([comment('a', 'omar', 1)]));
    renderSection({ kind: 'reader' });
    await list();
    expect(screen.queryByLabelText('Add a comment')).toBeNull();
    expect(
      screen.queryByRole('link', { name: 'Log in to comment' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Report|Edit|Delete/ }),
    ).toBeNull();
  });

  it('posts a comment, adds it at the end and counts it', async () => {
    api.listComments.mockResolvedValue(page([comment('a', 'omar', 1)]));
    api.addComment.mockResolvedValue(comment('n', 'me', 5, 'Great trip!'));
    renderSection();
    await list();
    const box = screen.getByLabelText('Add a comment');
    fireEvent.change(box, { target: { value: '  Great trip!  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    await waitFor(() =>
      expect(api.addComment).toHaveBeenCalledWith('p1', 'Great trip!'),
    );
    const items = within(await list()).getAllByRole('listitem');
    expect(items.at(-1)).toHaveTextContent('Great trip!');
    expect(
      screen.getByRole('heading', { name: '2 comments' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(box).toHaveValue(''));
  });

  it('does not post an empty comment', async () => {
    api.listComments.mockResolvedValue(page([]));
    renderSection();
    expect(await screen.findByText('No comments yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    expect(
      await screen.findByText('Write something before posting.'),
    ).toBeInTheDocument();
    expect(api.addComment).not.toHaveBeenCalled();
  });

  it("shows the API's error on the text box", async () => {
    api.listComments.mockResolvedValue(page([]));
    api.addComment.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { body: 'body must be at most 500 characters' },
      }),
    );
    renderSection();
    await screen.findByText('No comments yet.');
    fireEvent.change(screen.getByLabelText('Add a comment'), {
      target: { value: 'Hi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    expect(
      await screen.findByText('body must be at most 500 characters'),
    ).toBeInTheDocument();
  });

  it('lets the author edit their own comment, and only theirs', async () => {
    api.listComments.mockResolvedValue(
      page([comment('a', 'me', 1), comment('b', 'omar', 2)]),
    );
    api.updateComment.mockResolvedValue({
      ...comment('a', 'me', 1, 'Fixed typo'),
      updatedAt: '2026-12-01T11:00:00Z',
    });
    renderSection();
    const [mine, theirs] = within(await list()).getAllByRole('listitem');
    expect(
      within(theirs).queryByRole('button', { name: 'Edit your comment' }),
    ).toBeNull();
    expect(
      within(theirs).getByRole('button', { name: 'Report comment by Omar' }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(mine).getByRole('button', { name: 'Edit your comment' }),
    );
    const box = within(mine).getByLabelText('Edit your comment');
    expect(box).toHaveValue('Comment a');
    fireEvent.change(box, { target: { value: 'Fixed typo' } });
    fireEvent.click(within(mine).getByRole('button', { name: 'Save comment' }));
    await waitFor(() =>
      expect(api.updateComment).toHaveBeenCalledWith('a', 'Fixed typo'),
    );
    expect(await within(mine).findByText('Fixed typo')).toBeInTheDocument();
    expect(within(mine).getByText('(edited)')).toBeInTheDocument();
  });

  it("asks before deleting the author's comment, then removes it", async () => {
    api.listComments.mockResolvedValue(
      page([comment('a', 'me', 1), comment('b', 'omar', 2)]),
    );
    api.deleteComment.mockResolvedValue(undefined);
    renderSection();
    const [mine] = within(await list()).getAllByRole('listitem');
    fireEvent.click(
      within(mine).getByRole('button', { name: 'Delete your comment' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Delete your comment?',
    });
    expect(api.deleteComment).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete comment' }),
    );
    await waitFor(() => expect(api.deleteComment).toHaveBeenCalledWith('a'));
    await waitFor(() => expect(screen.queryByText('Comment a')).toBeNull());
    expect(
      screen.getByRole('heading', { name: '1 comment' }),
    ).toBeInTheDocument();
  });

  it('loads more comments, 10 at a time', async () => {
    api.listComments
      .mockResolvedValueOnce(page([comment('a', 'omar', 1)], 1, 2, 2))
      .mockResolvedValueOnce(page([comment('b', 'omar', 2)], 2, 2, 2));
    renderSection();
    await list();
    fireEvent.click(screen.getByRole('button', { name: 'Show more comments' }));
    expect(await screen.findByText('Comment b')).toBeInTheDocument();
    expect(api.listComments).toHaveBeenLastCalledWith('p1', 2);
    expect(
      screen.queryByRole('button', { name: 'Show more comments' }),
    ).toBeNull();
  });

  it('shows a load error with Try again', async () => {
    api.listComments
      .mockRejectedValueOnce(
        new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Offline' }),
      )
      .mockResolvedValueOnce(page([comment('a', 'omar', 1)]));
    renderSection();
    expect(
      await screen.findByText('We could not load the comments'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Comment a')).toBeInTheDocument();
  });

  it("marks the author's own comment that an admin hid", async () => {
    api.listComments.mockResolvedValue(
      page([{ ...comment('a', 'me', 1), hidden: true }]),
    );
    renderSection();
    expect(await screen.findByText('Hidden by an admin')).toBeInTheDocument();
  });
});
