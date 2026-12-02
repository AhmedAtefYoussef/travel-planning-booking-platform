'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Spinner } from '@/shared/ui/spinner';
import {
  cancelFlightBooking,
  cancelHotelBooking,
  getFlightRefundQuote,
  getHotelRefundQuote,
} from '../api/bookings-api';
import {
  cancelErrorMessage,
  cancelSuccessMessage,
  describeQuote,
  isBlockedStatus,
  type QuoteText,
} from '../model/cancellation';
import type { BookingKind } from '../model/params';

type QuoteState =
  | { status: 'loading' }
  | { status: 'ready'; text: QuoteText }
  | { status: 'blocked'; message: string }
  | { status: 'error'; message: string };

function failure(e: unknown): { status: number; code?: string } {
  return isApiError(e)
    ? { status: e.status, code: e.code }
    : { status: 0, code: undefined };
}

/**
 * Cancel a confirmed booking (FLT-26, HTL-21, PAY-03, GEN-03): the dialog first shows what the
 * refund would be, then cancels. The page is refreshed afterwards so the server renders CANCELLED
 * and the refund block. The API stays the authority: a 409 is shown in the dialog.
 */
export function CancelBooking({ kind, id }: { kind: BookingKind; id: string }) {
  const router = useRouter();
  const [quote, setQuote] = useState<QuoteState>({ status: 'loading' });
  const latest = useRef(0);

  function loadQuote() {
    const request = ++latest.current;
    setQuote({ status: 'loading' });
    const call =
      kind === 'flights' ? getFlightRefundQuote(id) : getHotelRefundQuote(id);
    call
      .then((q) => {
        if (latest.current === request) {
          setQuote({ status: 'ready', text: describeQuote(q, kind) });
        }
      })
      .catch((e: unknown) => {
        if (latest.current !== request) return;
        const { status, code } = failure(e);
        setQuote({
          status: isBlockedStatus(status) ? 'blocked' : 'error',
          message: cancelErrorMessage(status, code),
        });
      });
  }

  async function confirm() {
    let refund: { amountMinor: number; currency: string } | null | undefined;
    try {
      const booking =
        kind === 'flights'
          ? await cancelFlightBooking(id)
          : await cancelHotelBooking(id);
      refund = booking.refund;
    } catch (e) {
      const { status, code } = failure(e);
      // ConfirmDialog shows the message of the error and stays open.
      throw new Error(cancelErrorMessage(status, code));
    }
    toast.success(cancelSuccessMessage(refund));
    router.refresh();
  }

  const noun = kind === 'flights' ? 'flight booking' : 'hotel reservation';

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" onClick={loadQuote}>
          Cancel booking
        </Button>
      }
      title={`Cancel this ${noun}?`}
      description={<QuoteBody quote={quote} onRetry={loadQuote} />}
      confirmLabel="Yes, cancel booking"
      cancelLabel="Keep booking"
      destructive
      confirmDisabled={quote.status !== 'ready'}
      onConfirm={confirm}
    />
  );
}

/** Phrasing content only: the dialog description is a paragraph. */
function QuoteBody({
  quote,
  onRetry,
}: {
  quote: QuoteState;
  onRetry: () => void;
}) {
  return (
    <span className="block space-y-2" aria-live="polite">
      {quote.status === 'loading' ? (
        <span className="flex items-center gap-2">
          <Spinner label="Checking your refund" />
          <span>Checking your refund...</span>
        </span>
      ) : null}
      {quote.status === 'ready' ? (
        <>
          <span className="block font-medium text-foreground">
            {quote.text.headline}
          </span>
          <span className="block">{quote.text.tier}</span>
          <span className="block">{quote.text.next}</span>
        </>
      ) : null}
      {quote.status === 'blocked' ? (
        <span className="block font-medium text-destructive">
          {quote.message}
        </span>
      ) : null}
      {quote.status === 'error' ? (
        <>
          <span className="block font-medium text-destructive">
            {quote.message}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </>
      ) : null}
    </span>
  );
}
