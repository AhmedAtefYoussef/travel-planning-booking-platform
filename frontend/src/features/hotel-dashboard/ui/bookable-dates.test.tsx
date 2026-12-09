import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { addDays, todayIn } from '@/shared/lib/dates';
import { BookableDates } from './bookable-dates';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const updateRoom = vi.fn();
const replaceRoomRanges = vi.fn();
const addRoomRanges = vi.fn();
vi.mock('../api/mutations', () => ({
  replaceRoomRanges: (...a: unknown[]) => replaceRoomRanges(...a),
  addRoomRanges: (...a: unknown[]) => addRoomRanges(...a),
  blockRoomNights: vi.fn(),
  unblockRoomNights: vi.fn(),
  updateRoom: (...a: unknown[]) => updateRoom(...a),
  deleteRoom: vi.fn(),
}));

const today = todayIn();
const day = (n: number) => addDays(today, n);
const A = { from: day(10), to: day(20) };
const B = { from: day(30), to: day(40) };
const ENDED = { from: '2020-01-01', to: '2020-02-01' };
const room = { id: 'r1', number: '101', isActive: true };

/** The page reads the room with GET and hands its ranges over; nothing is read from this component. */
const show = (
  ranges: { from: string; to: string }[] = [B, A, ENDED],
  as = room,
) => render(<BookableDates hotelId="h1" room={as} initialRanges={ranges} />);

const conflict = (message: string) =>
  new ApiError({ status: 409, code: 'CONFLICT', message, fieldErrors: {} });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('BookableDates (HTL-04, HTL-05)', () => {
  it('lists the upcoming ranges earliest first and leaves out ended ones', () => {
    show();
    const list = screen.getByRole('list', { name: 'Bookable dates' });
    const items = list.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(`${A.from} to ${A.to}`);
    expect(items[1]).toHaveTextContent(`${B.from} to ${B.to}`);
  });

  it('reads nothing and changes nothing when it appears (no PATCH on mount)', () => {
    show();
    expect(updateRoom).not.toHaveBeenCalled();
    expect(replaceRoomRanges).not.toHaveBeenCalled();
    expect(addRoomRanges).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says so when there are no ranges yet', () => {
    show([]);
    expect(screen.getByText(/No bookable dates yet/)).toBeInTheDocument();
  });

  it('shows and edits the ranges of an inactive room too', () => {
    show([A], { ...room, isActive: false });
    expect(
      screen.getByRole('list', { name: 'Bookable dates' }),
    ).toHaveTextContent(`${A.from} to ${A.to}`);
    expect(screen.queryByText(/Reactivate/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `Change dates ${A.from} to ${A.to}` }),
    ).toBeEnabled();
  });

  it('changes one range by sending the whole list with that one change', async () => {
    replaceRoomRanges.mockResolvedValue({
      availability: [{ from: day(12), to: day(20) }, B],
    });
    show();
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Change dates ${A.from} to ${A.to}`,
      }),
    );
    fireEvent.change(
      screen.getByLabelText(/First night/, { selector: '[name="edit-from"]' }),
      {
        target: { value: day(12) },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save dates' }));
    await waitFor(() =>
      expect(replaceRoomRanges).toHaveBeenCalledWith('h1', 'r1', {
        ranges: [{ from: day(12), to: A.to }, B],
      }),
    );
    expect(
      await screen.findByText(`${day(12)} to ${A.to}`),
    ).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it('refuses an edit that overlaps another range without sending it', async () => {
    show();
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Change dates ${A.from} to ${A.to}`,
      }),
    );
    fireEvent.change(
      screen.getByLabelText(/Until/, { selector: '[name="edit-to"]' }),
      {
        target: { value: day(35) },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save dates' }));
    expect(
      await screen.findByText(/Ranges can touch but not overlap/),
    ).toBeInTheDocument();
    expect(replaceRoomRanges).not.toHaveBeenCalled();
  });

  it("shows the API's 409 reason when an edit would strand a booked night", async () => {
    replaceRoomRanges.mockRejectedValue(
      conflict(
        `These nights are booked or held and must stay bookable: ${day(11)}. Nothing was changed`,
      ),
    );
    show();
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Change dates ${A.from} to ${A.to}`,
      }),
    );
    fireEvent.change(
      screen.getByLabelText(/First night/, { selector: '[name="edit-from"]' }),
      {
        target: { value: day(15) },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save dates' }));
    expect(
      await screen.findByText(
        `These nights are booked or held and must stay bookable: ${day(11)}. Nothing was changed.`,
      ),
    ).toBeInTheDocument();
  });

  it('removes a range only after asking', async () => {
    replaceRoomRanges.mockResolvedValue({ availability: [B] });
    show();
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Remove dates ${A.from} to ${A.to}`,
      }),
    );
    expect(replaceRoomRanges).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove dates' }),
    );
    await waitFor(() =>
      expect(replaceRoomRanges).toHaveBeenCalledWith('h1', 'r1', {
        ranges: [B],
      }),
    );
  });

  it('shows the 409 reason in the dialog when a removal is refused', async () => {
    replaceRoomRanges.mockRejectedValue(conflict('These nights are booked'));
    show();
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Remove dates ${A.from} to ${A.to}`,
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove dates' }),
    );
    expect(
      await screen.findByText('These nights are booked.'),
    ).toBeInTheDocument();
  });

  it("adds a range and shows the room's new list", async () => {
    addRoomRanges.mockResolvedValue({
      availability: [A, B, { from: day(50), to: day(60) }],
    });
    show();
    await screen.findByRole('list', { name: 'Bookable dates' });
    fireEvent.change(
      document.querySelector('[name="add-from"]') as HTMLElement,
      {
        target: { value: day(50) },
      },
    );
    fireEvent.change(document.querySelector('[name="add-to"]') as HTMLElement, {
      target: { value: day(60) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add bookable dates' }));
    await waitFor(() =>
      expect(addRoomRanges).toHaveBeenCalledWith('h1', 'r1', {
        ranges: [{ from: day(50), to: day(60) }],
      }),
    );
    expect(
      await screen.findByText(`${day(50)} to ${day(60)}`),
    ).toBeInTheDocument();
  });
});
