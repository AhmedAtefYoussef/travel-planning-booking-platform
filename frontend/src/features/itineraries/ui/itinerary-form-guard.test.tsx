import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_ITINERARY_FORM } from '../model/itinerary-form';
import { ItineraryForm } from './itinerary-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

// jsdom has no ResizeObserver; the Radix checkbox measures itself with one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const leavePromptShown = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('ItineraryForm: unsaved changes (GEN-14)', () => {
  it('guards the page once the title is edited and Cancel asks first', async () => {
    const user = userEvent.setup();
    render(
      <ItineraryForm
        countries={[{ code: 'EG', name: 'Egypt' }]}
        defaultValues={EMPTY_ITINERARY_FORM}
        submitLabel="Create itinerary"
        cancelHref="/itineraries/mine"
        onSubmit={vi.fn(async () => {})}
      />,
    );
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/itineraries/mine',
    );
    expect(leavePromptShown()).toBe(false);
    await user.type(screen.getByLabelText(/title/i), 'Spring');
    expect(leavePromptShown()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Discard your changes?' }),
    ).toBeInTheDocument();
  });
});
