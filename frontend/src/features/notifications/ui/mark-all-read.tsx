'use client';

import { CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { markAllRead } from '../api/notifications-api';
import { NOTIFICATIONS_CHANGED } from '../model/notifications';

/** GEN-01: marks every unread notification read, then re-renders the list and updates the bell. */
export function MarkAllRead({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      const updated = await markAllRead();
      toast.success(
        updated === 0
          ? 'Everything was already read.'
          : `Marked ${updated} notification${updated === 1 ? '' : 's'} as read.`,
      );
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
      router.refresh();
    } catch (error) {
      toast.error(describeApiError(error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant="outline"
      onClick={() => void run()}
      disabled={disabled || pending}
    >
      {pending ? (
        <Spinner label="Marking all as read" />
      ) : (
        <CheckCheck aria-hidden="true" />
      )}
      Mark all as read
    </Button>
  );
}
