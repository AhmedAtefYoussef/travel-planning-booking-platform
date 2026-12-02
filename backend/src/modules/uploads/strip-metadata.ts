import type { SniffedImageType } from './image-signature';

/**
 * JPEG segments that only carry metadata: APP1 (EXIF, including GPS, and XMP), APP13 (IPTC/Photoshop)
 * and COM (free-text comments). APP0 (JFIF), APP2 (ICC colour profile) and APP14 (Adobe colour
 * transform) are kept because they change how the image is drawn.
 */
const JPEG_DROP = new Set([0xe1, 0xed, 0xfe]);
const SOS = 0xda;
/** Markers that stand alone, without a length (TEM and RST0..7). */
const isStandalone = (m: number) => m === 0x01 || (m >= 0xd0 && m <= 0xd7);

/** PNG chunks that only carry metadata: text, EXIF and the last-modified time. */
const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
const PNG_SIGNATURE_LENGTH = 8;

/**
 * GEN-08: removes metadata from an uploaded image before it is stored and served publicly, so a
 * photo cannot leak where it was taken (EXIF GPS), the device, or the author. Only whole metadata
 * segments/chunks are cut out; pixel data and everything else are copied byte for byte, so nothing
 * is re-encoded and no image library is needed.
 *
 * A file whose structure cannot be walked is returned unchanged (the type check has already passed;
 * rejecting it here would turn a privacy clean-up into a new upload error). When nothing is removed
 * the same buffer is returned.
 */
export function stripImageMetadata(
  buffer: Buffer,
  type: SniffedImageType,
): Buffer {
  const parts = type === 'image/jpeg' ? jpegParts(buffer) : pngParts(buffer);
  if (!parts) return buffer;
  const kept = parts.filter((p) => p.keep);
  if (kept.length === parts.length) return buffer;
  return Buffer.concat(kept.map((p) => buffer.subarray(p.start, p.end)));
}

interface Part {
  start: number;
  end: number;
  keep: boolean;
}

/** SOI, then length-prefixed segments up to SOS; everything from SOS on is copied as is. */
function jpegParts(buf: Buffer): Part[] | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  const parts: Part[] = [{ start: 0, end: 2, keep: true }];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    // Any number of 0xFF fill bytes may precede a marker.
    let j = i;
    while (j < buf.length && buf[j] === 0xff) j++;
    if (j >= buf.length) return null;
    const marker = buf[j];
    if (marker === 0x00) return null;
    if (isStandalone(marker)) {
      parts.push({ start: i, end: j + 1, keep: true });
      i = j + 1;
      continue;
    }
    if (j + 3 > buf.length) return null;
    const length = buf.readUInt16BE(j + 1);
    const end = j + 1 + length;
    if (length < 2 || end > buf.length) return null;
    if (marker === SOS) {
      parts.push({ start: i, end: buf.length, keep: true });
      return parts;
    }
    // Fill bytes before a dropped segment go with it.
    parts.push({ start: i, end, keep: !JPEG_DROP.has(marker) });
    i = end;
  }
  return null; // no SOS: not an image we can safely rewrite
}

/** Signature, then chunks of length + type + data + CRC, ending with IEND (anything after is dropped). */
function pngParts(buf: Buffer): Part[] | null {
  const parts: Part[] = [{ start: 0, end: PNG_SIGNATURE_LENGTH, keep: true }];
  let i = PNG_SIGNATURE_LENGTH;
  while (i + 8 <= buf.length) {
    const length = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + length;
    if (!/^[A-Za-z]{4}$/.test(type) || end > buf.length) return null;
    parts.push({ start: i, end, keep: !PNG_DROP.has(type) });
    i = end;
    if (type === 'IEND') {
      if (i < buf.length)
        parts.push({ start: i, end: buf.length, keep: false });
      return parts;
    }
  }
  return null; // truncated or no IEND
}
