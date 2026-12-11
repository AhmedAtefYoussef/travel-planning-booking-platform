import { Download } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { itineraryPdfUrl } from '../model/paths';

/** ITN-28 (bonus): download the itinerary as a PDF made by the API (owner only). */
export function DownloadPdfLink({ itineraryId }: { itineraryId: string }) {
  return (
    <Button asChild variant="outline" className="print:hidden">
      <a href={itineraryPdfUrl(itineraryId)} download>
        <Download aria-hidden="true" />
        Download PDF
      </a>
    </Button>
  );
}
