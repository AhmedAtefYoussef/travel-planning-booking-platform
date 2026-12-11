'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/shared/ui/button';

/**
 * ITN-28 (bonus): print the itinerary, or save it as a PDF from the browser's print dialog.
 * The print styles in globals.css hide the site header, footer and every button, so the page prints
 * as a clean itinerary (title, dates, days, activities and costs).
 */
export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()}>
      <Printer aria-hidden="true" />
      Print / Save as PDF
    </Button>
  );
}
