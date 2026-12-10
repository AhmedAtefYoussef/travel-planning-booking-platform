import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  push,
  refresh,
  toast,
  createPost,
  updatePost,
  attachItinerary,
  listMyItineraries,
  refreshPublicPost,
} = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
  createPost: vi.fn(),
  updatePost: vi.fn(),
  attachItinerary: vi.fn(),
  listMyItineraries: vi.fn(),
  refreshPublicPost: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('../api/editor-api', () => ({
  createPost,
  updatePost,
  attachItinerary,
  listMyItineraries,
}));
vi.mock('../api/refresh-post.action', () => ({ refreshPublicPost }));

import type { MyPost } from '../model/editor';
import { PostForm } from './post-form';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const EGYPT = '64b7f0c2a1b2c3d4e5f60aaa';
const NILE = '64b7f0c2a1b2c3d4e5f60bbb';
const option = (id: string, title: string) => ({
  id,
  title,
  countries: ['EG'],
  startDate: '2027-03-01',
  dayCount: 3,
  visibility: 'PUBLIC' as const,
  clonedFrom: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
});
const post = (over: Partial<MyPost> = {}): MyPost => ({
  id: ID,
  title: 'A week in Cairo',
  excerpt: 'Day one.',
  body: 'Day one.',
  author: { id: '64b7f0c2a1b2c3d4e5f60001', name: 'Malak' },
  tags: [],
  images: [],
  status: 'PUBLISHED',
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  isHidden: false,
  itinerary: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  refreshPublicPost.mockResolvedValue(undefined);
  listMyItineraries.mockResolvedValue({
    items: [option(EGYPT, 'Egypt in a week'), option(NILE, 'Nile')],
    page: 1,
    limit: 10,
    total: 2,
    totalPages: 1,
  });
});

describe('PostForm attach itinerary (BLG-13)', () => {
  it('attaches the chosen itinerary to a new post right after it is created', async () => {
    createPost.mockResolvedValue(post({ status: 'DRAFT' }));
    attachItinerary.mockResolvedValue(post());
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.selectOptions(
      await screen.findByLabelText('Attach an itinerary'),
      EGYPT,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(attachItinerary).toHaveBeenCalledWith(ID, EGYPT),
    );
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it('does not call the attach endpoint for a new post without a choice', async () => {
    createPost.mockResolvedValue(post());
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(createPost).toHaveBeenCalled());
    expect(attachItinerary).not.toHaveBeenCalled();
  });

  it('still opens My posts and says so when the attach step fails after the post was saved', async () => {
    createPost.mockResolvedValue(post());
    attachItinerary.mockRejectedValue(new Error('nope'));
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.selectOptions(
      await screen.findByLabelText('Attach an itinerary'),
      EGYPT,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('could not be attached'),
      ),
    );
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it('changing only the itinerary of an edited post saves just that, then refreshes the public page', async () => {
    attachItinerary.mockResolvedValue(post());
    render(<PostForm post={post()} />);
    await userEvent.selectOptions(
      await screen.findByLabelText('Attach an itinerary'),
      NILE,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(attachItinerary).toHaveBeenCalledWith(ID, NILE));
    expect(updatePost).not.toHaveBeenCalled();
    expect(refreshPublicPost).toHaveBeenCalledWith(ID);
    expect(refresh).toHaveBeenCalled();
  });

  it('detaches with null and shows the current attachment as selected', async () => {
    attachItinerary.mockResolvedValue(post());
    render(
      <PostForm
        post={post({
          itinerary: {
            id: EGYPT,
            title: 'Egypt in a week',
            dayCount: 3,
            countries: ['EG'],
          },
        })}
      />,
    );
    const select = await screen.findByLabelText('Attach an itinerary');
    expect(select).toHaveValue(EGYPT);
    await userEvent.selectOptions(select, 'No itinerary attached');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(attachItinerary).toHaveBeenCalledWith(ID, null));
  });

  it('an unchanged post with an unchanged itinerary sends nothing', async () => {
    render(<PostForm post={post()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(toast.info).toHaveBeenCalledWith(
      'Nothing to save: the post has not changed.',
    );
    expect(attachItinerary).not.toHaveBeenCalled();
    expect(updatePost).not.toHaveBeenCalled();
  });
});
