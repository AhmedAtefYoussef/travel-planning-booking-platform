'use client';

import { Bell } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/auth';
import { ROUTES } from '@/shared/config/routes';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { fetchUnreadCount } from '../api/notifications-api';
import {
  NOTIFICATIONS_CHANGED,
  POLL_IDLE_LIMIT_MS,
  POLL_INTERVAL_MS,
  badgeText,
} from '../model/notifications';

/**
 * Header bell with the unread count (GEN-01, FE-04). A Client Component that polls
 * GET /api/notifications/unread-count every 30 seconds while the tab is visible, at once when the tab
 * comes back, and whenever the notifications page marks something read. Guests see nothing.
 */
export function NotificationBell({
  intervalMs = POLL_INTERVAL_MS,
  className,
}: {
  intervalMs?: number;
  className?: string;
}) {
  const { state } = useAuth();
  // While an admin-set password is pending every API call but the change is refused with 403
  // PASSWORD_CHANGE_REQUIRED (ACC-07a), so there is nothing to poll and no page to link to yet.
  const signedIn =
    state.status === 'authenticated' && !state.user.mustChangePassword;
  const [count, setCount] = useState(0);

  const refresh = useCallback(async (passive = false) => {
    try {
      setCount(await fetchUnreadCount(passive ? { passive } : undefined));
    } catch {
      // Keep the last known count; the next poll tries again.
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const visible = () => document.visibilityState === 'visible';
    // Polling counts as session activity on the server, so it stops after a quiet spell (ACC-06).
    let lastInteraction = Date.now();
    const idle = () => Date.now() - lastInteraction > POLL_IDLE_LIMIT_MS;
    const interacted = () => {
      const wasIdle = idle();
      lastInteraction = Date.now();
      if (wasIdle && visible()) void refresh();
    };
    // setState runs after the awaited request, not synchronously in the effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const timer = window.setInterval(() => {
      // Passive: the server must not treat the timer as the user being active (ACC-06).
      if (visible() && !idle()) void refresh(true);
    }, intervalMs);
    const onVisibility = () => {
      if (!visible()) return;
      lastInteraction = Date.now();
      void refresh();
    };
    const onChanged = () => void refresh();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', interacted);
    window.addEventListener('keydown', interacted);
    window.addEventListener(NOTIFICATIONS_CHANGED, onChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', interacted);
      window.removeEventListener('keydown', interacted);
      window.removeEventListener(NOTIFICATIONS_CHANGED, onChanged);
    };
  }, [signedIn, intervalMs, refresh]);

  if (!signedIn) return null;
  const badge = badgeText(count);
  return (
    <Link
      href={ROUTES.notifications as Route}
      aria-label={badge ? `Notifications, ${count} unread` : 'Notifications'}
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon' }),
        'relative',
        className,
      )}
    >
      <Bell aria-hidden="true" />
      {badge ? (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-white"
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}
