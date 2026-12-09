import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { refresh, toast, uploadImages, removeImage, refreshPublicPost } =
  vi.hoisted(() => ({
    refresh: vi.fn(),
    toast: { success: vi.fn() },
    uploadImages: vi.fn(),
    removeImage: vi.fn(),
    refreshPublicPost: vi.fn(),
  }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('../api/editor-api', () => ({ uploadImages, removeImage }));
vi.mock('../api/refresh-post.action', () => ({ refreshPublicPost }));

import { ApiError } from '@/shared/api/errors';
import { PostPhotos } from './post-photos';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const url = (n: number) =>
  `/uploads/posts/0000000${n}-aaaa-4bbb-8ccc-dddddddddddd.png`;
const png = (name: string) => new File(['x'], name, { type: 'image/png' });
const fileInput = (container: HTMLElement) =>
  container.querySelector('input[type="file"]') as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  refreshPublicPost.mockResolvedValue(undefined);
});

describe('PostPhotos (BLG-10, GEN-08)', () => {
  it('shows each photo with descriptive alt text', () => {
    render(
      <PostPhotos post={{ id: ID, title: 'Nile', images: [url(1), url(2)] }} />,
    );
    expect(
      screen.getByRole('img', { name: 'Photo 1 of 2 in "Nile"' }),
    ).toHaveAttribute('src', url(1));
    expect(screen.getByText(/2 of 5 on this post/)).toBeInTheDocument();
  });

  it('uploads chosen photos and refreshes the page and the public post', async () => {
    uploadImages.mockResolvedValue({});
    const { container } = render(
      <PostPhotos post={{ id: ID, title: 'Nile', images: [] }} />,
    );
    expect(screen.getByText('No photos yet.')).toBeInTheDocument();
    const photo = png('boat.png');
    await userEvent.upload(fileInput(container), photo);
    await waitFor(() => expect(uploadImages).toHaveBeenCalledWith(ID, [photo]));
    expect(refreshPublicPost).toHaveBeenCalledWith(ID);
    expect(toast.success).toHaveBeenCalledWith('Photo added.');
    expect(refresh).toHaveBeenCalled();
  });

  it('refuses more photos than the post has room for, without uploading', async () => {
    const { container } = render(
      <PostPhotos
        post={{
          id: ID,
          title: 'Nile',
          images: [url(1), url(2), url(3), url(4)],
        }}
      />,
    );
    await userEvent.upload(fileInput(container), [png('a.png'), png('b.png')]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A post can have at most 5 photos. You can add 1 more.',
    );
    expect(uploadImages).not.toHaveBeenCalled();
  });

  it('disables adding when the post already has 5 photos', () => {
    render(
      <PostPhotos
        post={{ id: ID, title: 'Nile', images: [1, 2, 3, 4, 5].map(url) }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Add photos' })).toBeDisabled();
    expect(
      screen.getByText('Remove a photo to add another.'),
    ).toBeInTheDocument();
  });

  it("shows the API's reason when it refuses the photos", async () => {
    uploadImages.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { images: 'boat.png is not a JPG or PNG image' },
      }),
    );
    const { container } = render(
      <PostPhotos post={{ id: ID, title: 'Nile', images: [] }} />,
    );
    await userEvent.upload(fileInput(container), png('boat.png'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'boat.png is not a JPG or PNG image',
    );
  });

  it('removes a photo only after confirming, by its image id (GEN-03)', async () => {
    removeImage.mockResolvedValue({});
    render(<PostPhotos post={{ id: ID, title: 'Nile', images: [url(1)] }} />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove photo 1' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Remove this photo?')).toBeInTheDocument();
    expect(removeImage).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove photo' }),
    );
    await waitFor(() =>
      expect(removeImage).toHaveBeenCalledWith(
        ID,
        '00000001-aaaa-4bbb-8ccc-dddddddddddd',
      ),
    );
    expect(toast.success).toHaveBeenCalledWith('Photo removed.');
  });
});
