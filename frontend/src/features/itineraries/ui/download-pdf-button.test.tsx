import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { DownloadPdfButton } from './download-pdf-button';

const { downloadItineraryPdf, toastError } = vi.hoisted(() => ({
  downloadItineraryPdf: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../api/itineraries-api', () => ({ downloadItineraryPdf }));
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }));

describe('DownloadPdfButton (ITN-28)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('downloads the PDF of the itinerary and shows a spinner meanwhile', async () => {
    let finish!: () => void;
    downloadItineraryPdf.mockReturnValue(
      new Promise<void>((resolve) => (finish = resolve)),
    );
    render(<DownloadPdfButton itineraryId="i1" title="Nile trip" />);
    await userEvent.click(
      screen.getByRole('button', { name: /download pdf/i }),
    );
    expect(downloadItineraryPdf).toHaveBeenCalledWith('i1', 'Nile trip');
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Preparing PDF');
    finish();
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows an error message and a toast when the download fails, and allows a retry', async () => {
    downloadItineraryPdf.mockRejectedValueOnce(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Itinerary not found',
      }),
    );
    render(<DownloadPdfButton itineraryId="i1" title="Nile trip" />);
    await userEvent.click(
      screen.getByRole('button', { name: /download pdf/i }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/\S/);
    expect(toastError).toHaveBeenCalled();
    expect(screen.getByRole('button')).toBeEnabled();

    downloadItineraryPdf.mockResolvedValueOnce(undefined);
    await userEvent.click(
      screen.getByRole('button', { name: /download pdf/i }),
    );
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
