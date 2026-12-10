import { readFileSync } from 'node:fs';
import { create, type Font } from 'fontkit';

/**
 * DejaVu Sans (Bitstream Vera licence, published as OFL-1.1 by @fontsource), loaded from node_modules,
 * never committed. It covers Latin, Latin Extended, Greek and Cyrillic, so names such as "Łukasz Żółć"
 * print correctly; the built-in Helvetica only covers WinAnsi.
 */
const FONT_FILES = {
  regular: '@fontsource/dejavu-sans/files/dejavu-sans-latin-400-normal.woff',
  bold: '@fontsource/dejavu-sans/files/dejavu-sans-latin-700-normal.woff',
} as const;

export interface LoadedFont {
  data: Buffer;
  font: Font;
}
let fonts: Record<keyof typeof FONT_FILES, LoadedFont> | undefined;

export function loadFonts(): Record<keyof typeof FONT_FILES, LoadedFont> {
  if (!fonts) {
    const load = (file: string): LoadedFont => {
      const data = readFileSync(require.resolve(file));
      return { data, font: create(data) as Font };
    };
    fonts = { regular: load(FONT_FILES.regular), bold: load(FONT_FILES.bold) };
  }
  return fonts;
}

/**
 * Scripts printed left to right without shaping. Arabic, Hebrew, Indic and similar scripts need
 * shaping and bidi that pdfkit does not do, so even where the font has glyphs they would print
 * scrambled; such text is reported unprintable and the view uses a fallback.
 */
const SIMPLE_SCRIPT =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]*$/u;

/** True when both ticket fonts have a glyph for every character and no shaping is needed. */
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

/**
 * Text the PDF fonts can print: characters without a glyph (or from scripts that need shaping, such as
 * Arabic) become "?", line breaks are kept and other control characters become spaces. User text
 * (titles, notes) goes through this so a PDF never shows missing-glyph boxes or scrambled text.
 */
export function toPrintable(text: string): string {
  let out = '';
  for (const ch of text.replace(/\r\n?/g, '\n')) {
    if (ch === '\n') out += ch;
    else if (ch.codePointAt(0)! < 0x20 || ch === '\u007f') out += ' ';
    else out += canPrint(ch) ? ch : '?';
  }
  return out;
}
