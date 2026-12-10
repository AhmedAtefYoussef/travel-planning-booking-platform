import PDFDocument from 'pdfkit';
import { canPrint, loadFonts } from '../../../common/pdf/pdf-fonts';
import {
  eTicketLines,
  type ETicketLineStyle,
  type ETicketView,
} from './e-ticket.view';

export { canPrint };

const STYLES: Record<
  Exclude<ETicketLineStyle, 'gap'>,
  { font: 'regular' | 'bold'; size: number }
> = {
  title: { font: 'bold', size: 20 },
  heading: { font: 'bold', size: 13 },
  strong: { font: 'bold', size: 11 },
  body: { font: 'regular', size: 11 },
  small: { font: 'regular', size: 9 },
};

/**
 * FLT-23: lays the e-ticket out as an A4 PDF. Pure apart from reading the bundled font once: the view
 * in, the file out. Build the view with `canPrint` so unprintable names already have their fallback.
 * The info Title is the ASCII "E-ticket <reference>" (references are FL- plus [0-9A-Z]).
 */
export function renderETicket(view: ETicketView): Promise<Buffer> {
  const { regular, bold } = loadFonts();
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: {
        Title: `E-ticket ${view.reference}`,
        Subject: 'Flight e-ticket',
        Creator: 'Travel Planning and Booking Platform',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.registerFont('regular', regular.data);
    doc.registerFont('bold', bold.data);
    for (const line of eTicketLines(view)) {
      if (line.style === 'gap') {
        doc.moveDown(0.6);
        continue;
      }
      const { font, size } = STYLES[line.style];
      doc.font(font).fontSize(size).text(line.text);
    }
    doc.end();
  });
}
