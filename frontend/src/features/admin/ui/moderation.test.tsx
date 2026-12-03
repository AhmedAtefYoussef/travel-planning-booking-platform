import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { AdminReport } from '../model/reports';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import {
  AdminContentActions,
  DirectModerationForm,
} from './content-moderation';
import { ReportRowActions } from './report-row-actions';

const report: AdminReport = {
  id: '6730c5f1e4b0a1b2c3d4e600',
  targetType: 'ITINERARY',
  targetId: '6730c5f1e4b0a1b2c3d4e5f6',
  reason: 'Spam: the same advert on every itinerary',
  status: 'OPEN',
  createdAt: '2026-11-18T10:15:00.000Z',
  reporterId: '6730c5f1e4b0a1b2c3d4e5aa',
  resolvedBy: null,
  resolvedAt: null,
};
const ID = '6730c5f1e4b0a1b2c3d4e5f6';

beforeEach(() => {
  refresh.mockReset();
  toast.success.mockReset();
});

describe('ReportRowActions (GEN-10, GEN-03)', () => {
  it('hides the content after confirming, with the note', async () => {
    const resolve = vi.fn().mockResolvedValue({ otherReportsResolved: 2 });
    const onResolved = vi.fn();
    const u = userEvent.setup();
    render(
      <ReportRowActions
        report={report}
        resolve={resolve}
        onResolved={onResolved}
      />,
    );
    await u.click(
      screen.getByRole('button', {
        name: 'Hide content: itinerary report',
      }),
    );
    const dialog = screen.getByRole('alertdialog');
    expect(
      within(dialog).getByText('Hide the reported content?'),
    ).toBeVisible();
    await u.type(within(dialog).getByLabelText(/^Note/), 'Advert');
    await u.click(within(dialog).getByRole('button', { name: 'Hide content' }));
    await waitFor(() => expect(onResolved).toHaveBeenCalled());
    expect(resolve).toHaveBeenCalledWith(report.id, 'HIDE', 'Advert');
    expect(toast.success).toHaveBeenCalledWith(
      'Content hidden. 2 other reports of it were closed too.',
    );
  });

  it('cancel does nothing', async () => {
    const resolve = vi.fn();
    const u = userEvent.setup();
    render(
      <ReportRowActions
        report={report}
        resolve={resolve}
        onResolved={vi.fn()}
      />,
    );
    await u.click(screen.getByRole('button', { name: /^Delete content/ }));
    await u.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(resolve).not.toHaveBeenCalled();
  });

  it('explains a report another admin already resolved', async () => {
    const resolve = vi.fn().mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'REPORT_ALREADY_RESOLVED',
        message: 'x',
      }),
    );
    const onResolved = vi.fn();
    const u = userEvent.setup();
    render(
      <ReportRowActions
        report={report}
        resolve={resolve}
        onResolved={onResolved}
      />,
    );
    await u.click(screen.getByRole('button', { name: /^Dismiss/ }));
    await u.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Dismiss',
      }),
    );
    expect(
      await screen.findByText(/Another admin already resolved this report/),
    ).toBeVisible();
    expect(onResolved).not.toHaveBeenCalled();
  });

  it('shows no actions for a resolved report', () => {
    const { container } = render(
      <ReportRowActions
        report={{ ...report, status: 'DISMISSED' }}
        resolve={vi.fn()}
        onResolved={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('AdminContentActions and DirectModerationForm (GEN-10)', () => {
  const result = (outcome: 'HIDDEN' | 'DELETED', reportsResolved = 0) => ({
    targetType: 'POST' as const,
    targetId: ID,
    outcome,
    reportsResolved,
  });

  it('deletes an item after confirming', async () => {
    const remove = vi.fn().mockResolvedValue(result('DELETED', 1));
    const onDone = vi.fn();
    const u = userEvent.setup();
    render(
      <AdminContentActions
        type="POST"
        id={ID}
        remove={remove}
        onDone={onDone}
      />,
    );
    await u.click(screen.getByRole('button', { name: 'Delete post' }));
    await u.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Delete',
      }),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(remove).toHaveBeenCalledWith('post', ID);
    expect(toast.success).toHaveBeenCalledWith(
      'Post deleted. 1 open report was closed.',
    );
  });

  it('explains content that is already hidden', async () => {
    const hide = vi.fn().mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'CONTENT_ALREADY_HIDDEN',
        message: 'x',
      }),
    );
    const u = userEvent.setup();
    render(<AdminContentActions type="REVIEW" id={ID} hide={hide} />);
    await u.click(screen.getByRole('button', { name: 'Hide review' }));
    await u.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Hide',
      }),
    );
    expect(
      await screen.findByText('This content is already hidden.'),
    ).toBeVisible();
  });

  it('the direct form needs a valid id and sends the chosen type', async () => {
    const hide = vi
      .fn()
      .mockResolvedValue({ ...result('HIDDEN'), targetType: 'COMMENT' });
    const u = userEvent.setup();
    render(<DirectModerationForm hide={hide} />);
    expect(screen.getByRole('button', { name: 'Hide post' })).toBeDisabled();
    await u.type(screen.getByLabelText(/^Content id/), 'abc');
    expect(screen.getByText(/Enter a valid id/)).toBeVisible();
    await u.clear(screen.getByLabelText(/^Content id/));
    await u.selectOptions(screen.getByLabelText(/^Content type/), 'COMMENT');
    await u.type(screen.getByLabelText(/^Content id/), ID);
    await u.click(screen.getByRole('button', { name: 'Hide comment' }));
    await u.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Hide',
      }),
    );
    await waitFor(() => expect(hide).toHaveBeenCalledWith('comment', ID));
    expect(screen.getByLabelText(/^Content id/)).toHaveValue('');
  });
});

describe('ReportsView (GEN-10)', () => {
  it('shows each time once with its zone, and the outcome of resolved reports', async () => {
    const { ReportsView } = await import('./reports-view');
    const resolved: AdminReport = {
      ...report,
      id: '6730c5f1e4b0a1b2c3d4e601',
      status: 'HIDDEN',
      resolvedBy: '6730c5f1e4b0a1b2c3d4e5ab',
      resolvedAt: '2026-11-18T11:00:00.000Z',
      resolutionNote: 'Advert removed',
    };
    render(
      <ReportsView
        query={{ filters: { status: 'HIDDEN' }, page: 1 }}
        result={{
          ok: true,
          page: {
            items: [resolved],
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1,
          },
        }}
      />,
    );
    const table = screen.getByRole('table');
    expect(table).not.toHaveTextContent('UTC UTC');
    expect(within(table).getByText('Wed, Nov 18, 10:15 UTC')).toBeVisible();
    expect(within(table).getByText('Advert removed')).toBeVisible();
    expect(within(table).getAllByText('Content hidden').length).toBeGreaterThan(
      0,
    );
  });
});
