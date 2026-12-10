'use client';

import { DownloadButton } from '@/shared/ui/download-button';
import { downloadPassengerCsv } from '../api/mutations';

/** FLT-29: the passenger CSV of one flight, fetched with the session refresh and a clear error. */
export function ExportPassengersButton({ flightId }: { flightId: string }) {
  return (
    <DownloadButton
      variant="outline"
      onDownload={() => downloadPassengerCsv(flightId)}
    >
      Export passengers (CSV)
    </DownloadButton>
  );
}
