import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { Notification } from '../model/notifications';

const push = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));

let status = 'authenticated';
let mustChangePassword = false;
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({
    state: {
      status,
      user: status === 'authenticated' ? { mustChangePassword } : null,
    },
  }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const apiMocks = vi.hoisted(() => ({
  fetchUnreadCount: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
}));
vi.mock('../api/notifications-api', () => apiMocks);

import { NOTIFICATIONS_CHANGED } from '../model/notifications';
import { MarkAllRead } from './mark-all-read';
import { NotificationBell } from './notification-bell';
import { NotificationItem } from './notification-item';

const unread: Notification = {
  id: '6af0f1c2c77901aa9f228700',
  type: 'BOOKING_CONFIRMED',
  title: 'Booking confirmed',
  body: 'Your flight CAI -> DXB is confirmed.',
  link: '/bookings/flights/6af0eaaec77901aa9f228660',
  readAt: null,
  createdAt: '2026-12-03T11:55:00.000Z',
};
const NOW = '2026-12-03T12:00:00.000Z';

beforeEach(() => {
  status = 'authenticated';
  mustChangePassword = false;
  push.mockReset();
  refresh.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  Object.values(apiMocks).forEach((m) => m.mockReset());
});
afterEach(() => vi.useRealTimers());

describe('NotificationBell (FE-04)', () => {
  it('stays away while a temporary password is pending (ACC-07a)', () => {
    mustChangePassword = true;
    render(<NotificationBell />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(apiMocks.fetchUnreadCount).not.toHaveBeenCalled();
  });

  it('shows the unread count and links to the page', async () => {
    apiMocks.fetchUnreadCount.mockResolvedValue(3);
    render(<NotificationBell />);
    const link = await screen.findByRole('link', {
      name: 'Notifications, 3 unread',
    });
    expect(link).toHaveAttribute('href', '/account/notifications');
    expect(link).toHaveTextContent('3');
  });

  it('shows no badge at zero and nothing for guests', async () => {
    apiMocks.fetchUnreadCount.mockResolvedValue(0);
    const { rerender } = render(<NotificationBell />);
    expect(
      await screen.findByRole('link', { name: 'Notifications' }),
    ).toBeVisible();
    status = 'guest';
    rerender(<NotificationBell />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('polls, and updates at once when the page marks items read', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    apiMocks.fetchUnreadCount
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(5)
      .mockResolvedValue(0);
    render(<NotificationBell intervalMs={1000} />);
    await screen.findByRole('link', { name: 'Notifications, 2 unread' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    await screen.findByRole('link', { name: 'Notifications, 5 unread' });
    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    });
    await screen.findByRole('link', { name: 'Notifications' });
  });

  it('stops polling after 25 idle minutes and resumes on interaction (ACC-06)', async () => {
    vi.useFakeTimers();
    apiMocks.fetchUnreadCount.mockResolvedValue(1);
    render(<NotificationBell intervalMs={60_000} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const calls = () => apiMocks.fetchUnreadCount.mock.calls.length;
    expect(calls()).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25 * 60_000);
    });
    const atLimit = calls();
    expect(atLimit).toBeGreaterThan(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    expect(calls()).toBe(atLimit);

    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(calls()).toBe(atLimit + 1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(calls()).toBe(atLimit + 2);
  });

  it('marks timer polls as passive so they do not renew the idle window, but not user-driven refreshes (ACC-06)', async () => {
    vi.useFakeTimers();
    apiMocks.fetchUnreadCount.mockResolvedValue(1);
    render(<NotificationBell intervalMs={60_000} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(apiMocks.fetchUnreadCount).toHaveBeenLastCalledWith(undefined);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(apiMocks.fetchUnreadCount).toHaveBeenLastCalledWith({
      passive: true,
    });
    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(apiMocks.fetchUnreadCount).toHaveBeenLastCalledWith(undefined);
  });

  it('keeps the last count when a poll fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    apiMocks.fetchUnreadCount
      .mockResolvedValueOnce(4)
      .mockRejectedValue(
        new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
      );
    render(<NotificationBell intervalMs={1000} />);
    await screen.findByRole('link', { name: 'Notifications, 4 unread' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(
      screen.getByRole('link', { name: 'Notifications, 4 unread' }),
    ).toBeVisible();
  });
});

describe('NotificationItem (GEN-01)', () => {
  function renderItem(n: Notification = unread) {
    return render(
      <ul>
        <NotificationItem notification={n} now={NOW} />
      </ul>,
    );
  }

  it('shows the type, text, age and unread state', () => {
    renderItem();
    expect(screen.getByText('Booking confirmed')).toBeVisible();
    expect(screen.getByText('5 minutes ago')).toBeVisible();
    expect(screen.getByText('(unread)')).toBeInTheDocument();
  });

  it('marks one as read and tells the bell', async () => {
    apiMocks.markRead.mockResolvedValue({ ...unread, readAt: NOW });
    const changed = vi.fn();
    window.addEventListener(NOTIFICATIONS_CHANGED, changed);
    const u = userEvent.setup();
    renderItem();
    await u.click(screen.getByRole('button', { name: /Mark as read/ }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Mark as read/ })).toBeNull(),
    );
    expect(apiMocks.markRead).toHaveBeenCalledWith(unread.id);
    expect(changed).toHaveBeenCalled();
    window.removeEventListener(NOTIFICATIONS_CHANGED, changed);
  });

  it('opening the related page marks it read first', async () => {
    apiMocks.markRead.mockResolvedValue({ ...unread, readAt: NOW });
    const u = userEvent.setup();
    renderItem();
    await u.click(screen.getByRole('button', { name: 'View' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(unread.link));
    expect(apiMocks.markRead).toHaveBeenCalled();
  });

  it('a read item has no mark button and opens directly', async () => {
    const u = userEvent.setup();
    renderItem({ ...unread, readAt: NOW });
    expect(screen.queryByRole('button', { name: /Mark as read/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'View' }));
    expect(apiMocks.markRead).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith(unread.link);
  });

  it('reports a failure and stays unread', async () => {
    apiMocks.markRead.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'x' }),
    );
    const u = userEvent.setup();
    renderItem();
    await u.click(screen.getByRole('button', { name: /Mark as read/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /Mark as read/ })).toBeVisible();
  });
});

describe('MarkAllRead', () => {
  it('marks all, refreshes the list and the bell', async () => {
    apiMocks.markAllRead.mockResolvedValue(3);
    const u = userEvent.setup();
    render(<MarkAllRead />);
    await u.click(screen.getByRole('button', { name: /Mark all as read/ }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith(
      'Marked 3 notifications as read.',
    );
  });

  it('is disabled when there is nothing to mark', () => {
    render(<MarkAllRead disabled />);
    expect(
      screen.getByRole('button', { name: /Mark all as read/ }),
    ).toBeDisabled();
  });
});
