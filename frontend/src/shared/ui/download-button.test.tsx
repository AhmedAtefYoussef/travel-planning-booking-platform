import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { DownloadButton } from './download-button';

const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: toastError } }));

describe('FLT-23 / FLT-29 DownloadButton', () => {
  it('shows a loading state while the download runs, then re-enables', async () => {
    let finish!: () => void;
    const onDownload = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    render(<DownloadButton onDownload={onDownload}>Get ticket</DownloadButton>);
    await userEvent.click(screen.getByRole('button', { name: 'Get ticket' }));
    const busy = screen.getByRole('button', { name: /Get ticket/ });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Downloading');
    finish();
    await waitFor(() => expect(busy).toBeEnabled());
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows the API error message as a toast and recovers', async () => {
    const onDownload = vi.fn(() =>
      Promise.reject(
        new ApiError({
          status: 409,
          code: 'BOOKING_NOT_CONFIRMED',
          message: 'Only confirmed bookings have an e-ticket.',
        }),
      ),
    );
    render(<DownloadButton onDownload={onDownload}>Get ticket</DownloadButton>);
    await userEvent.click(screen.getByRole('button', { name: 'Get ticket' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledOnce());
    expect(toastError.mock.calls[0][0]).toContain('e-ticket');
    expect(screen.getByRole('button', { name: 'Get ticket' })).toBeEnabled();
  });
});
