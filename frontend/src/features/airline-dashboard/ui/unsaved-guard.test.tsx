import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CreateFlightForm } from './flight-form';
import { BaggageForm } from './policy-forms';
import { ProfileForm } from './profile-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('../api/mutations', () => ({
  createFlight: vi.fn(),
  updateFlight: vi.fn(),
  updateAirline: vi.fn(),
  uploadLogo: vi.fn(),
  setBaggagePolicy: vi.fn(),
  setCancellationPolicy: vi.fn(),
  addCabin: vi.fn(),
  updateCabin: vi.fn(),
}));

/** True when the page would show the browser's "Leave site?" prompt. */
function leavePromptShown(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('Airline dashboard forms: unsaved changes (GEN-14)', () => {
  it('New flight: Cancel is a link to the flights list while untouched', () => {
    render(<CreateFlightForm airports={[]} />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/moderator/airline/flights',
    );
    expect(leavePromptShown()).toBe(false);
  });

  it('New flight: typing a flight number guards the page and Cancel asks first', async () => {
    const user = userEvent.setup();
    render(<CreateFlightForm airports={[]} />);
    await user.type(screen.getByLabelText(/flight number/i), 'MS777');
    expect(leavePromptShown()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Discard your changes?' }),
    ).toBeInTheDocument();
  });

  it('Airline profile: editing the name guards the page', async () => {
    const user = userEvent.setup();
    render(
      <ProfileForm
        airline={{ id: 'a1', name: 'EgyptAir', code: 'MS', logoUrl: null }}
      />,
    );
    expect(leavePromptShown()).toBe(false);
    await user.type(screen.getByLabelText(/airline name/i), 'X');
    expect(leavePromptShown()).toBe(true);
  });

  it('Baggage policy: editing guards the page', async () => {
    const user = userEvent.setup();
    render(<BaggageForm airlineId="a1" currency="USD" current={null} />);
    expect(leavePromptShown()).toBe(false);
    await user.type(screen.getByLabelText(/price per extra bag/i), '20');
    expect(leavePromptShown()).toBe(true);
  });
});
