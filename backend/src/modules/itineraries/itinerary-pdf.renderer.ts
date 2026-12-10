import PDFDocument from 'pdfkit';
import { loadFonts, toPrintable } from '../../common/pdf/pdf-fonts';
import type {
  ItineraryPdfLine,
  ItineraryPdfLineStyle,
} from './itinerary-pdf.view';

const STYLES: Record<
  Exclude<ItineraryPdfLineStyle, 'gap'>,
  { font: 'regular' | 'bold'; size: number }
> = {
  title: { font: 'bold', size: 20 },
  heading: { font: 'bold', size: 14 },
  subheading: { font: 'bold', size: 12 },
  body: { font: 'regular', size: 11 },
  small: { font: 'regular', size: 9 },
};

const MARGIN = 50;
const INDENT = 18;

/**
 * ITN-28: lays the itinerary out as an A4 PDF (text flows over as many pages as needed). Pure apart from
 * reading the bundled font once: lines in, file out. `title` is the document title, shown by viewers.
 */
export function renderItineraryPdf(
  title: string,
  lines: readonly ItineraryPdfLine[],
): Promise<Buffer> {
  const { regular, bold } = loadFonts();
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: MARGIN,
      info: {
        Title: toPrintable(title).replace(/\s+/g, ' ').slice(0, 200),
        Subject: 'Travel itinerary',
        Creator: 'Travel Planning and Booking Platform',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.registerFont('regular', regular.data);
    doc.registerFont('bold', bold.data);
    for (const line of lines) {
      if (line.style === 'gap') {
        doc.moveDown(0.6);
        continue;
      }
      const { font, size } = STYLES[line.style];
      const indent = (line.indent ?? 0) * INDENT;
      doc
        .font(font)
        .fontSize(size)
        .text(line.text, MARGIN + indent, undefined, {
          width: doc.page.width - 2 * MARGIN - indent,
        });
    }
    doc.end();
  });
}
