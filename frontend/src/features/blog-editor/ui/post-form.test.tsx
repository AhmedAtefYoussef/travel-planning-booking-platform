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
  refreshPublicPost,
} = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
  createPost: vi.fn(),
  updatePost: vi.fn(),
  attachItinerary: vi.fn(),
  refreshPublicPost: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('../api/editor-api', () => ({
  createPost,
  updatePost,
  attachItinerary,
}));
vi.mock('../api/refresh-post.action', () => ({ refreshPublicPost }));

import { ApiError } from '@/shared/api/errors';
import type { MyPost } from '../model/editor';
import { PostForm } from './post-form';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const post = (over: Partial<MyPost> = {}): MyPost => ({
  id: ID,
  title: 'A week in Cairo',
  excerpt: 'Day one.',
  body: 'Day one.',
  author: { id: '64b7f0c2a1b2c3d4e5f60001', name: 'Malak' },
  tags: ['egypt'],
  images: [],
  status: 'DRAFT',
  publishedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  isHidden: false,
  itinerary: null,
  ...over,
});
const validation = (fieldErrors: Record<string, string>) =>
  new ApiError({
    status: 400,
    code: 'VALIDATION_FAILED',
    message: 'Validation failed',
    fieldErrors,
  });

beforeEach(() => {
  vi.clearAllMocks();
  refreshPublicPost.mockResolvedValue(undefined);
});

describe('PostForm: writing a post (BLG-01, BLG-08, BLG-10)', () => {
  it('requires a title and a body before anything is sent (GEN-02)', async () => {
    render(<PostForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(
      await screen.findByText('Give your post a title.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Write something before saving.'),
    ).toBeInTheDocument();
    expect(createPost).not.toHaveBeenCalled();
  });

  it('shows live counters for the title and the body', async () => {
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    expect(screen.getByText('4 / 150')).toBeInTheDocument();
    expect(screen.getByText('0 / 20,000')).toBeInTheDocument();
  });

  it('publishes with the trimmed fields and tags, then opens My posts', async () => {
    createPost.mockResolvedValue(post({ status: 'PUBLISHED' }));
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), '  A week in Cairo ');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Day one.');
    await userEvent.type(screen.getByLabelText('Tags'), 'Egypt{Enter}food,');
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith({
        title: 'A week in Cairo',
        body: 'Day one.',
        tags: ['egypt', 'food'],
        status: 'PUBLISHED',
        images: [],
      }),
    );
    expect(toast.success).toHaveBeenCalledWith('Post published.');
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it('saves a draft with the photos chosen in the form', async () => {
    createPost.mockResolvedValue(post());
    const { container } = render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const photo = new File(['x'], 'boat.png', { type: 'image/png' });
    await userEvent.upload(input, photo);
    expect(
      screen.getByRole('img', { name: 'Photo 1: boat.png' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(createPost).toHaveBeenCalled());
    expect(createPost.mock.calls[0][0]).toMatchObject({
      status: 'DRAFT',
      images: [photo],
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Draft saved. Only you can see it.',
    );
  });

  it('refuses a file that is not JPG or PNG and never adds it (GEN-08)', async () => {
    const { container } = render(<PostForm />);
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    await userEvent.upload(
      input,
      new File(['x'], 'notes.pdf', { type: 'application/pdf' }),
      { applyAccept: false },
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      '"notes.pdf" is not a JPG or PNG image.',
    );
    expect(screen.queryByRole('list', { name: 'Photos to upload' })).toBeNull();
  });

  it("puts the API's field errors on the matching inputs", async () => {
    createPost.mockRejectedValue(
      validation({ title: 'title must be 1-150 characters' }),
    );
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(
      await screen.findByText('title must be 1-150 characters'),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the API's photo error next to the photos, not as a form alert", async () => {
    createPost.mockRejectedValue(
      validation({ images: 'each image must be a JPG or PNG file' }),
    );
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'each image must be a JPG or PNG file',
    );
  });
});

describe('PostForm: editing a post (BLG-04, BLG-08)', () => {
  it('offers Publish and Save draft for a draft, and sends only what changed', async () => {
    updatePost.mockResolvedValue(post({ status: 'PUBLISHED' }));
    render(<PostForm post={post()} />);
    expect(screen.queryByText('Photos to upload')).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove tag egypt' }),
    );
    await userEvent.type(screen.getByLabelText('Tags'), 'nile');
    await userEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(updatePost).toHaveBeenCalledWith(ID, {
        tags: ['nile'],
        status: 'PUBLISHED',
      }),
    );
    expect(refreshPublicPost).toHaveBeenCalledWith(ID);
    expect(toast.success).toHaveBeenCalledWith('Post published.');
    expect(refresh).toHaveBeenCalled();
  });

  it('offers Save changes and Move to drafts for a published post', async () => {
    updatePost.mockResolvedValue(post());
    render(<PostForm post={post({ status: 'PUBLISHED' })} />);
    expect(
      screen.getByRole('button', { name: 'Save changes' }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Move to drafts' }),
    );
    await waitFor(() =>
      expect(updatePost).toHaveBeenCalledWith(ID, { status: 'DRAFT' }),
    );
    expect(toast.success).toHaveBeenCalledWith(
      'Moved to drafts. Readers can no longer see it.',
    );
  });

  it('says so instead of saving when nothing changed', async () => {
    render(<PostForm post={post({ status: 'PUBLISHED' })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(
        'Nothing to save: the post has not changed.',
      ),
    );
    expect(updatePost).not.toHaveBeenCalled();
  });

  it('shows a failure that belongs to no field above the buttons', async () => {
    updatePost.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Post not found',
      }),
    );
    render(<PostForm post={post()} />);
    await userEvent.type(screen.getByLabelText(/Title/), '!');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /may have been removed/,
    );
  });
});

describe('PostForm: unsaved changes (GEN-14)', () => {
  it('leaves at once with Cancel when nothing was typed', () => {
    render(<PostForm />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/blog/mine',
    );
  });

  it('asks before discarding edits, and can keep editing', async () => {
    const user = userEvent.setup();
    render(<PostForm post={post()} />);
    const title = screen.getByLabelText(/Title/);
    const before = (title as HTMLInputElement).value;
    await user.type(title, ' and Giza');
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Discard your changes?' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(push).not.toHaveBeenCalled();
    expect(title).toHaveValue(`${before} and Giza`);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it('warns before the tab is closed only while there are edits', async () => {
    const user = userEvent.setup();
    render(<PostForm />);
    const leaving = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leaving()).toBe(false);
    await user.type(screen.getByLabelText(/Title/), 'Aswan');
    expect(leaving()).toBe(true);
    await user.clear(screen.getByLabelText(/Title/));
    expect(leaving()).toBe(false);
  });
});

describe('PostForm: showing an itinerary with the post (BLG-13)', () => {
  const CAIRO = { id: '64b7f0c2a1b2c3d4e5f60aa1', title: 'Four days in Cairo' };
  const NILE = { id: '64b7f0c2a1b2c3d4e5f60aa2', title: 'Down the Nile' };
  const picker = () => screen.getByRole('combobox', { name: /Itinerary/ });

  it('offers only the public itineraries it is given, with None first', () => {
    render(<PostForm itineraries={[CAIRO, NILE]} />);
    const options = Array.from(
      (picker() as HTMLSelectElement).options,
      (o) => o.textContent,
    );
    expect(options).toEqual(['None', 'Four days in Cairo', 'Down the Nile']);
  });

  it('explains how to get an itinerary to choose when there is none', () => {
    render(<PostForm />);
    expect(
      screen.getByText(/Make one of your itineraries public/),
    ).toBeInTheDocument();
  });

  it('attaches the chosen itinerary once the new post exists', async () => {
    const user = userEvent.setup();
    createPost.mockResolvedValue(post());
    attachItinerary.mockResolvedValue(post({ itinerary: CAIRO }));
    render(<PostForm itineraries={[CAIRO]} />);
    await user.type(screen.getByLabelText(/Title/), 'A week in Cairo');
    await user.type(screen.getByLabelText(/Your story/), 'Day one.');
    await user.selectOptions(picker(), CAIRO.id);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(attachItinerary).toHaveBeenCalledWith(ID, CAIRO.id),
    );
    expect(createPost.mock.invocationCallOrder[0]).toBeLessThan(
      attachItinerary.mock.invocationCallOrder[0],
    );
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it('keeps a new post and opens its editor when attaching fails', async () => {
    const user = userEvent.setup();
    createPost.mockResolvedValue(post());
    attachItinerary.mockRejectedValue(
      validation({ itineraryId: 'Choose one of your public itineraries.' }),
    );
    render(<PostForm itineraries={[CAIRO]} />);
    await user.type(screen.getByLabelText(/Title/), 'A week in Cairo');
    await user.type(screen.getByLabelText(/Your story/), 'Day one.');
    await user.selectOptions(picker(), CAIRO.id);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(`/blog/mine/${ID}/edit`),
    );
    expect(toast.error).toHaveBeenCalled();
  });

  it('changes only the itinerary on an edit, then refreshes the public page', async () => {
    const user = userEvent.setup();
    attachItinerary.mockResolvedValue(post({ itinerary: NILE }));
    render(
      <PostForm
        post={post({ itinerary: CAIRO })}
        itineraries={[CAIRO, NILE]}
      />,
    );
    expect(picker()).toHaveValue(CAIRO.id);
    await user.selectOptions(picker(), NILE.id);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(attachItinerary).toHaveBeenCalledWith(ID, NILE.id),
    );
    expect(updatePost).not.toHaveBeenCalled();
    expect(refreshPublicPost).toHaveBeenCalledWith(ID);
  });

  it('detaches with None', async () => {
    const user = userEvent.setup();
    attachItinerary.mockResolvedValue(post());
    render(
      <PostForm post={post({ itinerary: CAIRO })} itineraries={[CAIRO]} />,
    );
    await user.selectOptions(picker(), '');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(attachItinerary).toHaveBeenCalledWith(ID, null));
  });

  it("shows the API's refusal on the itinerary field", async () => {
    const user = userEvent.setup();
    attachItinerary.mockRejectedValue(
      validation({ itineraryId: 'Choose one of your public itineraries.' }),
    );
    render(<PostForm post={post()} itineraries={[CAIRO]} />);
    await user.selectOptions(picker(), CAIRO.id);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(
      await screen.findByText('Choose one of your public itineraries.'),
    ).toBeInTheDocument();
  });

  it('counts a changed itinerary as an unsaved change (GEN-14)', async () => {
    const user = userEvent.setup();
    render(<PostForm post={post()} itineraries={[CAIRO]} />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument();
    await user.selectOptions(picker(), CAIRO.id);
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('still offers the attached itinerary when the list does not include it', () => {
    render(<PostForm post={post({ itinerary: CAIRO })} />);
    expect(picker()).toHaveValue(CAIRO.id);
  });
});
