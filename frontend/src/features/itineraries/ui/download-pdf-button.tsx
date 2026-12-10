'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { downloadItineraryPdf } from '../api/itineraries-api';
import { errorText } from '../model/error-text';

/**
 * ITN-28: downloads the itinerary as a PDF through the shared API client (an expired session is
 * refreshed once). Shows a spinner while the file is made and a message when it fails. It is hidden
 * when printing (the `no-print` class, see globals.css).
 */
export function DownloadPdfButton({
  itineraryId,
  title,
}: {
  itineraryId: string;
  title: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setLoading(true);
    setError(null);
    try {
      await downloadItineraryPdf(itineraryId, title);
    } catch (e) {
      const message = errorText(e);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print flex flex-col items-start gap-1 sm:items-end">
      <Button variant="outline" onClick={download} disabled={loading}>
        {loading ? (
          <Spinner label="Preparing PDF" />
        ) : (
          <Download aria-hidden="true" />
        )}
        Download PDF
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
