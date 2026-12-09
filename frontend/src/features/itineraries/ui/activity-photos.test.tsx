import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { Activity } from '../model/days';
import { ActivityPhotos } from './activity-photos';

const { uploadActivityImages } = vi.hoisted(() => ({
  uploadActivityImages: vi.fn(),
}));

vi.mock('../api/itineraries-api', () => ({
  uploadActivityImages,
  deleteActivityImage: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function activity(images: number): Activity {
  return {
    id: 'a1',
    dayId: 'd1',
    name: 'Pyramids',
    description: 'Visit',
    time: null,
    costMinor: null,
    currency: null,
    images: Array.from({ length: images }, (_, i) => `/uploads/p${i}.jpg`),
  };
}

const jpg = (name: string) => new File(['x'], name, { type: 'image/jpeg' });

function renderPhotos(images: number) {
  render(<ActivityPhotos activity={activity(images)} onChange={vi.fn()} />);
  // The hidden input sits behind the "Add photos" button; `accept` is checked by the form itself.
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  return { input, user: userEvent.setup({ applyAccept: false }) };
}

describe('ActivityPhotos checks before uploading (ITN-12, GEN-08)', () => {
  beforeEach(() => {
    uploadActivityImages.mockReset();
  });

  it('refuses a 6th photo without sending anything', async () => {
    const { input, user } = renderPhotos(4);
    await user.upload(input, [jpg('a.jpg'), jpg('b.jpg')]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'You can add 1 more photo (at most 5 per activity).',
    );
    expect(uploadActivityImages).not.toHaveBeenCalled();
  });

  it('refuses a GIF without sending anything', async () => {
    const { input, user } = renderPhotos(0);
    await user.upload(input, new File(['x'], 'cat.gif', { type: 'image/gif' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      '"cat.gif" is not a JPG or PNG image.',
    );
    expect(uploadActivityImages).not.toHaveBeenCalled();
  });

  it('describes the "Add photos" button with the limits', () => {
    renderPhotos(2);
    expect(
      screen.getByRole('button', { name: 'Add photos' }),
    ).toHaveAccessibleDescription(
      '2 of 5 photos. JPG or PNG, up to 5 MB each.',
    );
  });

  it('keeps the recovery hint when the session has ended (GEN-16)', async () => {
    uploadActivityImages.mockImplementation(async () => {
      throw new ApiError({
        status: 401,
        code: 'UNAUTHENTICATED',
        message: 'Your session has ended.',
      });
    });
    const { input, user } = renderPhotos(0);
    await user.upload(input, jpg('a.jpg'));
    expect(uploadActivityImages).toHaveBeenCalledOnce();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please sign in again to continue.',
    );
  });
});
