import { renderTextPdf } from '../../../common/pdf/text-pdf';
import { eTicketLines, type ETicketView } from './e-ticket.view';

/** True when the ticket fonts can print this text (shared with ITN-28, see common/pdf). */
export { canPrint } from '../../../common/pdf/text-pdf';

/**
 * FLT-23: lays the e-ticket out as an A4 PDF. Pure apart from reading the bundled font once: the view
 * in, the file out. Build the view with `canPrint` so unprintable names already have their fallback.
 * The info Title is the ASCII "E-ticket <reference>" (references are FL- plus [0-9A-Z]).
 */
export function renderETicket(view: ETicketView): Promise<Buffer> {
  return renderTextPdf(eTicketLines(view), {
    Title: `E-ticket ${view.reference}`,
    Subject: 'Flight e-ticket',
  });
}
