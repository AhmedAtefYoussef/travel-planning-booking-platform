import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { ReportButton } from './report-button';

const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const api = vi.hoisted(() => ({ reportContent: vi.fn() }));
vi.mock('../api/interactions-api', () => api);

async function openDialog() {
  render(
    <ReportButton
      targetType="COMMENT"
      targetId="c1"
      itemName="comment by Omar"
    />,
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Report comment by Omar' }),
  );
  return screen.findByRole('alertdialog', { name: 'Report this comment?' });
}

describe('ReportButton (GEN-09)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks for a reason before sending anything', async () => {
    const dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Send report' }),
    );
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Tell us what is wrong with it.',
    );
    expect(api.reportContent).not.toHaveBeenCalled();
  });

  it('sends the trimmed reason, thanks the user and closes', async () => {
    api.reportContent.mockResolvedValue(undefined);
    const dialog = await openDialog();
    const reason = within(dialog).getByLabelText(/Reason/);
    fireEvent.change(reason, { target: { value: '  Spam link  ' } });
    expect(within(dialog).getByText('13 / 500')).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Send report' }),
    );
    await waitFor(() =>
      expect(api.reportContent).toHaveBeenCalledWith(
        'COMMENT',
        'c1',
        'Spam link',
      ),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith(
      'Thanks. An admin will review this comment.',
    );
  });

  it('closes and says so when the item was already reported', async () => {
    api.reportContent.mockRejectedValue(
      new ApiError({ status: 409, code: 'REPORT_ALREADY_FILED', message: 'x' }),
    );
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText(/Reason/), {
      target: { value: 'Spam' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Send report' }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toast.info).toHaveBeenCalledWith(
      'You have already reported this comment.',
    );
  });

  it('stays open with the reason when the API fails otherwise', async () => {
    api.reportContent.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Comment not found',
      }),
    );
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText(/Reason/), {
      target: { value: 'Spam' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Send report' }),
    );
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});
