import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { PhotosManager } from './photos-manager';
import { PoliciesForm } from './policies-form';
import { ProfileForm } from './profile-form';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const uploadHotelImages = vi.fn();
const deleteHotelImage = vi.fn();
const updateHotel = vi.fn();
const setHotelPolicies = vi.fn();
vi.mock('../api/mutations', () => ({
  uploadHotelImages: (...a: unknown[]) => uploadHotelImages(...a),
  deleteHotelImage: (...a: unknown[]) => deleteHotelImage(...a),
  updateHotel: (...a: unknown[]) => updateHotel(...a),
  setHotelPolicies: (...a: unknown[]) => setHotelPolicies(...a),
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

  it('removes an outside-link photo from the list, after asking', async () => {
    updateHotel.mockResolvedValue({});
    const kept = '/uploads/hotels/3f2b8c1e-5d4a-4b7f-9e2a-1c3d5e7f9a0b.png';
    const link = 'https://example.com/old.jpg';
    render(<PhotosManager hotel={{ ...HOTEL, photos: [link, kept] }} />);
    fireEvent.click(screen.getByRole('button', { name: /delete photo 1/i }));
    expect(
      await screen.findByText(/link to another website/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    await waitFor(() =>
      expect(updateHotel).toHaveBeenCalledWith('h1', { photos: [kept] }),
    );
    expect(deleteHotelImage).not.toHaveBeenCalled();
  });
});

describe('ProfileForm (HTL-01, GEN-02)', () => {
  const hotel = {
    id: 'h1',
    name: 'Nile View',
    address: '12 Corniche El Nil',
    cityId: 'cairo',
    description: 'Riverside.',
    starClass: 4,
    amenities: ['WiFi'],
  };
  const destinations = [
    {
      code: 'EG',
      name: 'Egypt',
      cities: [{ cityId: 'cairo', name: 'Cairo' }],
    },
  ];

  it('keeps Save disabled until something changes', () => {
    render(<ProfileForm hotel={hotel} destinations={destinations} />);
    const save = screen.getByRole('button', { name: 'Save details' });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/hotel name/i), {
      target: { value: 'Nile View Hotel' },
    });
    expect(save).toBeEnabled();
  });

  it("puts the API's field errors on their inputs", async () => {
    updateHotel.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { address: 'address is too long' },
      }),
    );
    render(<ProfileForm hotel={hotel} destinations={destinations} />);
    fireEvent.change(screen.getByLabelText(/hotel name/i), {
      target: { value: 'Nile View Hotel' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('address is too long')).toBeInTheDocument();
    expect(screen.getByLabelText(/address/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('offers "Not rated" only while the hotel has no stars', () => {
    const { unmount } = render(
      <ProfileForm hotel={hotel} destinations={destinations} />,
    );
    expect(
      screen.queryByRole('option', { name: 'Not rated' }),
    ).not.toBeInTheDocument();
    unmount();
    render(
      <ProfileForm
        hotel={{ ...hotel, starClass: null }}
        destinations={destinations}
      />,
    );
    expect(
      screen.getByRole('option', { name: 'Not rated' }),
    ).toBeInTheDocument();
  });
});

describe('PoliciesForm (HTL-09, HTL-10)', () => {
  const current = {
    checkInTime: '14:00',
    checkOutTime: '12:00',
    cancellationTiers: [
      { daysBefore: 2, refundPercent: 50 },
      { daysBefore: 7, refundPercent: 100 },
    ],
  };

  it('lists tiers most generous first and previews the refund', () => {
    render(<PoliciesForm hotelId="h1" current={current} />);
    const days = screen.getAllByLabelText(/at least/i);
    expect(days.map((d) => (d as HTMLInputElement).value)).toEqual(['7', '2']);
    expect(
      screen.getByText('refunds 100% of the reservation total.'),
    ).toBeInTheDocument();
  });

  it('saves the times and the whole list of tiers', async () => {
    setHotelPolicies.mockResolvedValue({});
    render(<PoliciesForm hotelId="h1" current={current} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add tier' }));
    const days = screen.getAllByLabelText(/at least/i);
    const refunds = screen.getAllByLabelText(/refund \(%\)/i);
    fireEvent.change(days[2], { target: { value: '30' } });
    fireEvent.change(refunds[2], { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save policies' }));
    await waitFor(() =>
      expect(setHotelPolicies).toHaveBeenCalledWith('h1', {
        checkInTime: '14:00',
        checkOutTime: '12:00',
        cancellationTiers: [
          { daysBefore: 7, refundPercent: 100 },
          { daysBefore: 2, refundPercent: 50 },
          { daysBefore: 30, refundPercent: 100 },
        ],
      }),
    );
  });

  it('blocks a repeated threshold before saving', async () => {
    render(<PoliciesForm hotelId="h1" current={current} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add tier' }));
    fireEvent.change(screen.getAllByLabelText(/at least/i)[2], {
      target: { value: '7' },
    });
    fireEvent.change(screen.getAllByLabelText(/refund \(%\)/i)[2], {
      target: { value: '10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save policies' }));
    expect(
      await screen.findByText('7 days is already used by another tier.'),
    ).toBeInTheDocument();
    expect(setHotelPolicies).not.toHaveBeenCalled();
  });
});

describe('PoliciesForm for a hotel without times yet (HTL-09)', () => {
  it('starts the times empty and saves once they are filled in', async () => {
    setHotelPolicies.mockResolvedValue({});
    render(
      <PoliciesForm
        hotelId="h1"
        current={{
          checkInTime: null,
          checkOutTime: null,
          cancellationTiers: [],
        }}
      />,
    );
    const checkIn = screen.getByLabelText(/check-in from/i) as HTMLInputElement;
    const checkOut = screen.getByLabelText(/check-out by/i) as HTMLInputElement;
    expect(checkIn.value).toBe('');
    expect(checkOut.value).toBe('');
    const save = screen.getByRole('button', { name: 'Save policies' });
    expect(save).toBeDisabled();
    fireEvent.change(checkIn, { target: { value: '15:00' } });
    fireEvent.change(checkOut, { target: { value: '11:00' } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() =>
      expect(setHotelPolicies).toHaveBeenCalledWith('h1', {
        checkInTime: '15:00',
        checkOutTime: '11:00',
        cancellationTiers: [],
      }),
    );
  });

  it('numbers each tier row for screen readers', () => {
    render(
      <PoliciesForm
        hotelId="h1"
        current={{
          checkInTime: '14:00',
          checkOutTime: '12:00',
          cancellationTiers: [
            { daysBefore: 7, refundPercent: 100 },
            { daysBefore: 2, refundPercent: 50 },
          ],
        }}
      />,
    );
    expect(screen.getByLabelText(/tier 2: days before check-in/i)).toHaveValue(
      '2',
    );
  });
});
