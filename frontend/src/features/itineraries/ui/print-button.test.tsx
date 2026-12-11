import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrintButton } from './print-button';

describe('PrintButton (ITN-28)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens the browser print dialog, where the itinerary can be saved as a PDF', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    render(<PrintButton />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Print / Save as PDF' }),
    );
    expect(print).toHaveBeenCalledOnce();
  });
});
