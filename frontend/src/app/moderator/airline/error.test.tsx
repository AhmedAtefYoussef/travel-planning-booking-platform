import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AirlineDashboardError from './error';

describe('Airline dashboard error boundary (GEN-04)', () => {
  it('offers a retry and a way back to the dashboard', async () => {
    const retry = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<AirlineDashboardError error={new Error('boom')} retry={retry} />);
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
    expect(
      screen.getByRole('link', { name: 'Back to the airline dashboard' }),
    ).toHaveAttribute('href', '/moderator/airline');
  });
});
