import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PoliciesForm } from './policies-form';
import { ProfileForm } from './profile-form';
import { NewRoomForm, RoomDetailsForm } from './room-forms';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('../api/mutations', () => ({
  createRoom: vi.fn(),
  updateRoom: vi.fn(),
  updateHotel: vi.fn(),
  setHotelPolicies: vi.fn(),
}));

/** True when the page would show the browser's "Leave site?" prompt. */
function leavePromptShown(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('Hotel dashboard forms: unsaved changes (GEN-14)', () => {
  it('Add a room: Cancel is a plain link and no prompt while the form is untouched', () => {
    render(<NewRoomForm hotelId="h1" currency="USD" roomsHref="/rooms" />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/rooms',
    );
    expect(leavePromptShown()).toBe(false);
  });

  it('Add a room: edits switch on the leave prompt and Cancel asks first', async () => {
    const user = userEvent.setup();
    render(<NewRoomForm hotelId="h1" currency="USD" roomsHref="/rooms" />);
    await user.type(screen.getByLabelText(/room number or name/i), '301');
    expect(leavePromptShown()).toBe(true);
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Discard your changes?' }),
    ).toBeInTheDocument();
  });

  it('Edit room: typing a new price switches on the leave prompt', async () => {
    const user = userEvent.setup();
    render(
      <RoomDetailsForm
        hotelId="h1"
        roomId="r1"
        currency="USD"
        current={{ beds: 1, maxOccupancy: 2, priceMinor: 10000 }}
      />,
    );
    expect(leavePromptShown()).toBe(false);
    const price = screen.getByLabelText(/price per night/i);
    await user.clear(price);
    await user.type(price, '120');
    expect(leavePromptShown()).toBe(true);
  });

  it('Hotel profile: editing the name guards the page', async () => {
    const user = userEvent.setup();
    render(
      <ProfileForm
        hotel={{
          id: 'h1',
          name: 'Nile View',
          address: '1 Corniche',
          cityId: 'c1',
          description: 'A hotel',
          starClass: 4,
          amenities: [],
        }}
        destinations={[
          {
            code: 'EG',
            name: 'Egypt',
            cities: [{ cityId: 'c1', name: 'Cairo' }],
          },
        ]}
      />,
    );
    expect(leavePromptShown()).toBe(false);
    await user.type(screen.getByLabelText(/hotel name/i), ' II');
    expect(leavePromptShown()).toBe(true);
  });

  it('Hotel policies: editing the check-in time guards the page', async () => {
    const user = userEvent.setup();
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
    expect(leavePromptShown()).toBe(false);
    await user.type(screen.getByLabelText(/^check-in from/i), '14:00');
    expect(leavePromptShown()).toBe(true);
  });
});
