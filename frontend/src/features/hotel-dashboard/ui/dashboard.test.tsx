import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotosManager } from './photos-manager';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const uploadHotelImages = vi.fn();
const deleteHotelImage = vi.fn();
vi.mock('../api/mutations', () => ({
  uploadHotelImages: (...a: unknown[]) => uploadHotelImages(...a),
  deleteHotelImage: (...a: unknown[]) => deleteHotelImage(...a),
}));

const HOTEL = { id: 'h1', name: 'Nile View', photos: [] as string[] };
const MB = 1024 * 1024;

function choose(files: File[]) {
  const input = document.getElementById('hotel-photos') as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
}

const sized = (name: string, type: string, bytes: number) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
};

beforeEach(() => vi.clearAllMocks());

describe('PhotosManager (GEN-08, HTL-01)', () => {
  it('refuses a GIF and a 6 MB file without uploading', () => {
    render(<PhotosManager hotel={HOTEL} />);
    choose([sized('a.gif', 'image/gif', MB)]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'a.gif is not a JPG or PNG image.',
    );
    choose([sized('big.png', 'image/png', 6 * MB)]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'big.png is larger than 5 MB.',
    );
    expect(uploadHotelImages).not.toHaveBeenCalled();
  });

  it('uploads good files and refreshes the page', async () => {
    uploadHotelImages.mockResolvedValue({});
    render(<PhotosManager hotel={HOTEL} />);
    choose([sized('a.png', 'image/png', MB)]);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(uploadHotelImages).toHaveBeenCalledWith('h1', [expect.any(File)]);
  });

  it('disables adding once the hotel has 5 photos', () => {
    const photos = Array.from(
      { length: 5 },
      (_, i) => `/uploads/hotels/3f2b8c1e-5d4a-4b7f-9e2a-1c3d5e7f9a0${i}.png`,
    );
    render(<PhotosManager hotel={{ ...HOTEL, photos }} />);
    expect(screen.getByRole('button', { name: /add photos/i })).toBeDisabled();
    expect(screen.getByText(/5 of 5 used/)).toBeInTheDocument();
  });

  it('asks before deleting a photo (GEN-03)', async () => {
    deleteHotelImage.mockResolvedValue({});
    const id = '3f2b8c1e-5d4a-4b7f-9e2a-1c3d5e7f9a0b';
    render(
      <PhotosManager
        hotel={{ ...HOTEL, photos: [`/uploads/hotels/${id}.png`] }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /delete photo 1/i }));
    expect(deleteHotelImage).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete photo' }),
    );
    await waitFor(() =>
      expect(deleteHotelImage).toHaveBeenCalledWith('h1', id),
    );
  });
});
