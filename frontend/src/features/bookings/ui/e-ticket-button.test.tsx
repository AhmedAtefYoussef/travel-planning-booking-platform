import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ETicketButton } from './e-ticket-button';

const get = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/client', () => ({ api: { GET: get } }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

describe('FLT-23 e-ticket download through the API client', () => {
  let saved: string[];

  beforeEach(() => {
    saved = [];
    URL.createObjectURL = vi.fn(() => 'blob:ticket');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    get.mockReset();
    toastError.mockReset();
  });

  it('requests the PDF as a blob and saves it under the server file name', async () => {
    get.mockResolvedValue({
      data: new Blob(['%PDF']),
      response: new Response('%PDF', {
        status: 200,
        headers: {
          'content-disposition': 'attachment; filename="e-ticket-AB12.pdf"',
        },
      }),
    });
    render(<ETicketButton bookingId="b/1" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Download e-ticket' }),
    );
    await waitFor(() => expect(saved).toEqual(['e-ticket-AB12.pdf']));
    expect(get).toHaveBeenCalledWith('/api/flight-bookings/{id}/e-ticket', {
      params: { path: { id: 'b/1' } },
      parseAs: 'blob',
    });
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows a readable message, not raw JSON, when the session is gone', async () => {
    get.mockResolvedValue({
      error: {
        statusCode: 401,
        code: 'UNAUTHENTICATED',
        message: 'Unauthorized',
      },
      response: new Response(null, { status: 401 }),
    });
    render(<ETicketButton bookingId="b1" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Download e-ticket' }),
    );
    await waitFor(() => expect(toastError).toHaveBeenCalledOnce());
    expect(String(toastError.mock.calls[0][0])).not.toContain('{');
    expect(saved).toEqual([]);
  });
});
