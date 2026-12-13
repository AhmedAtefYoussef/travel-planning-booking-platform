import { readFileSync } from 'node:fs';
import { create, type Font } from 'fontkit';
import type PDFKit from 'pdfkit';

/**
 * Shared PDF text layout (FLT-23 e-ticket, ITN-28 itinerary export).
 *
 * DejaVu Sans (Bitstream Vera licence, published as OFL-1.1 by @fontsource), loaded from node_modules,
 * never committed. It covers Latin, Latin Extended, Greek and Cyrillic, so names such as "Łukasz Żółć"
 * print correctly; the built-in Helvetica only covers WinAnsi.
 */
interface LoadedFont {
  data: Buffer;
  font: Font;
}
let fonts: { regular: LoadedFont; bold: LoadedFont } | undefined;

/** Reads one font file into the buffer pdfkit embeds and the fontkit font used to test glyph coverage. */
function loadFont(path: string): LoadedFont {
  const data = readFileSync(path);
  return { data, font: create(data) as Font };
}

function loadFonts(): { regular: LoadedFont; bold: LoadedFont } {
  // Each path is a literal inside its own require.resolve() on purpose. A serverless bundler (Vercel's
  // file tracer) copies only the files it can see statically, so a path passed in through a variable
  // left the .woff files out of the deployed function, and every PDF request failed with a 500.
  fonts ??= {
    regular: loadFont(
      require.resolve('@fontsource/dejavu-sans/files/dejavu-sans-latin-400-normal.woff'),
    ),
    bold: loadFont(
      require.resolve('@fontsource/dejavu-sans/files/dejavu-sans-latin-700-normal.woff'),
    ),
  };
  return fonts;
}

/**
 * Scripts printed left to right without shaping. Arabic, Hebrew, Indic and similar scripts need
 * shaping and bidi that pdfkit does not do, so even where the font has glyphs they would print
 * scrambled; such text is reported unprintable and the caller uses a fallback.
 */
const SIMPLE_SCRIPT =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]*$/u;

/**
 * pdfkit is loaded on first use, not at startup: its font dependency (fontkit) is an ES module, which
 * serverless runtimes cannot require(), so loading it eagerly would stop the whole API from starting.
 * import() reaches pdfkit's ES build; Jest's CommonJS sandbox has no import(), so tests use require().
 */
async function loadPdfKit(): Promise<typeof PDFKit> {
  if (process.env.NODE_ENV === 'test') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('pdfkit') as typeof PDFKit;
  }
  return (await import('pdfkit')).default;
}

/** True when both fonts have a glyph for every character and no shaping is needed (no control characters). */
export function canPrint(text: string): boolean {
  if (!SIMPLE_SCRIPT.test(text)) return false;
  const { regular, bold } = loadFonts();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20) return false;
    if (
      !regular.font.hasGlyphForCodePoint(cp) ||
      !bold.font.hasGlyphForCodePoint(cp)
    ) {
      return false;
    }
  }
  return true;
}

export type PdfLineStyle =
  'title' | 'heading' | 'strong' | 'body' | 'small' | 'gap';

export interface PdfLine {
  text: string;
  style: PdfLineStyle;
}

export interface PdfInfo {
  /** ASCII document title shown by PDF viewers. */
  Title: string;
  Subject: string;
}

const STYLES: Record<
  Exclude<PdfLineStyle, 'gap'>,
  { font: 'regular' | 'bold'; size: number }
> = {
  title: { font: 'bold', size: 20 },
  heading: { font: 'bold', size: 13 },
  strong: { font: 'bold', size: 11 },
  body: { font: 'regular', size: 11 },
  small: { font: 'regular', size: 9 },
};

/**
 * Lays styled text lines out as an A4 PDF, wrapping long lines and adding pages as needed. Pure apart
 * from reading the bundled fonts once: the lines in, the file out. Pass only text `canPrint` accepts.
 */
export async function renderTextPdf(
  lines: readonly PdfLine[],
  info: PdfInfo,
): Promise<Buffer> {
  const { regular, bold } = loadFonts();
  const PDFDocument = await loadPdfKit();
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { ...info, Creator: 'Travel Planning and Booking Platform' },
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
      doc.font(font).fontSize(size).text(line.text);
    }
    doc.end();
  });
}
