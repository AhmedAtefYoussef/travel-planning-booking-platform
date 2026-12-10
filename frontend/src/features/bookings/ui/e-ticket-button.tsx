'use client';

import { DownloadButton } from '@/shared/ui/download-button';
import { downloadETicket } from '../api/bookings-api';

/** FLT-23: the e-ticket PDF, fetched with the session refresh and a clear error instead of raw JSON. */
export function ETicketButton({ bookingId }: { bookingId: string }) {
  return (
    <DownloadButton
      variant="outline"
      size="sm"
      onDownload={() => downloadETicket(bookingId)}
    >
      Download e-ticket
    </DownloadButton>
  );
}
