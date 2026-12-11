import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExportPassengersButton } from './export-passengers-button';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/client', () => ({ api: { GET: get } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

describe('FLT-29 passenger CSV export through the API client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    get.mockReset();
  });

  it('requests the CSV as a blob and saves it', async () => {
    const saved: string[] = [];
    URL.createObjectURL = vi.fn(() => 'blob:csv');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    get.mockResolvedValue({
      data: new Blob(['name,passport']),
      response: new Response('x', { status: 200 }),
    });
    render(<ExportPassengersButton flightId="f1" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Export passengers (CSV)' }),
    );
    await waitFor(() => expect(saved).toEqual(['passengers.csv']));
    expect(get).toHaveBeenCalledWith('/api/flights/{id}/passengers/export', {
      params: { path: { id: 'f1' } },
      parseAs: 'blob',
    });
  });
});
