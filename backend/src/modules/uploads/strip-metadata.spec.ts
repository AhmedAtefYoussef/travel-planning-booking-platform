import { stripImageMetadata } from './strip-metadata';

/** A JPEG marker segment: FF <marker>, a big-endian length that counts itself, then the payload. */
function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const APP0 = segment(
  0xe0,
  Buffer.from('JFIF\0\x01\x02\0\0\x01\0\x01\0\0', 'latin1'),
);
const EXIF = segment(
  0xe1,
  Buffer.from('Exif\0\0GPS 30.0444N 31.2357E', 'latin1'),
);
const XMP = segment(
  0xe1,
  Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>', 'latin1'),
);
const ICC = segment(
  0xe2,
  Buffer.from('ICC_PROFILE\0\x01\x01profile', 'latin1'),
);
const IPTC = segment(0xed, Buffer.from('Photoshop 3.0\0author', 'latin1'));
const COMMENT = segment(0xfe, Buffer.from('taken at home', 'latin1'));
const DQT = segment(0xdb, Buffer.alloc(65, 1));
const SOS = segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0]));
// Entropy-coded data may contain FF 00 stuffing and a marker-like FF E1 that must survive untouched.
const SCAN = Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xe1, 0x00, 0x05]);

function jpeg(...parts: Buffer[]): Buffer {
  return Buffer.concat([SOI, ...parts, SOS, SCAN, EOI]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A PNG chunk: length, type, data, CRC over type + data. */
function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IHDR = chunk(
  'IHDR',
  Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
);
const IDAT = chunk(
  'IDAT',
  Buffer.from([0x78, 0x9c, 0x63, 0x60, 0, 0, 0, 2, 0, 1]),
);
const IEND = chunk('IEND', Buffer.alloc(0));
const PLTE = chunk('PLTE', Buffer.from([0, 0, 0]));
const ICCP = chunk('iCCP', Buffer.from('sRGB\0\0profile', 'latin1'));

function png(...middle: Buffer[]): Buffer {
  return Buffer.concat([PNG_SIG, IHDR, ...middle, IDAT, IEND]);
}

describe('stripImageMetadata (GEN-08)', () => {
  describe('JPEG', () => {
    it('removes EXIF, XMP, IPTC and comment segments and keeps everything else byte for byte', () => {
      const input = jpeg(APP0, EXIF, XMP, ICC, IPTC, COMMENT, DQT);
      const out = stripImageMetadata(input, 'image/jpeg');
      expect(out).toEqual(jpeg(APP0, ICC, DQT));
      expect(out.includes(Buffer.from('GPS'))).toBe(false);
      expect(out.includes(Buffer.from('taken at home'))).toBe(false);
    });

    it('copies the scan data after SOS untouched, even when it holds marker-like bytes', () => {
      const out = stripImageMetadata(jpeg(EXIF, DQT), 'image/jpeg');
      expect(out.subarray(out.length - SCAN.length - EOI.length)).toEqual(
        Buffer.concat([SCAN, EOI]),
      );
    });

    it('returns the same buffer when there is nothing to remove', () => {
      const input = jpeg(APP0, DQT);
      expect(stripImageMetadata(input, 'image/jpeg')).toBe(input);
    });

    it('skips fill bytes between segments', () => {
      const input = Buffer.concat([
        SOI,
        Buffer.from([0xff, 0xff]),
        EXIF,
        DQT,
        SOS,
        SCAN,
        EOI,
      ]);
      expect(stripImageMetadata(input, 'image/jpeg')).toEqual(jpeg(DQT));
    });

    it.each([
      [
        'a segment length below 2',
        Buffer.concat([SOI, Buffer.from([0xff, 0xe1, 0, 1])]),
      ],
      [
        'a segment longer than the file',
        Buffer.concat([SOI, Buffer.from([0xff, 0xe1, 0x7f, 0xff, 1, 2])]),
      ],
      [
        'a byte that is not a marker',
        Buffer.concat([SOI, Buffer.from([0x12, 0x34])]),
      ],
      ['a file that ends before SOS', Buffer.concat([SOI, EXIF])],
      ['only a header', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])],
    ])('leaves a malformed file with %s unchanged', (_, input) => {
      expect(stripImageMetadata(input, 'image/jpeg')).toBe(input);
    });
  });

  describe('PNG', () => {
    it('removes text, eXIf and tIME chunks and keeps the rest byte for byte', () => {
      const input = png(
        chunk('tEXt', Buffer.from('Author\0me', 'latin1')),
        chunk('zTXt', Buffer.from('Comment\0\0x', 'latin1')),
        chunk('iTXt', Buffer.from('GPS\0\0\0\0\0here', 'latin1')),
        chunk('eXIf', Buffer.from('MM\0*GPS', 'latin1')),
        chunk('tIME', Buffer.from([7, 0xea, 12, 2, 10, 0, 0])),
        ICCP,
        PLTE,
      );
      const out = stripImageMetadata(input, 'image/png');
      expect(out).toEqual(png(ICCP, PLTE));
      expect(out.includes(Buffer.from('GPS'))).toBe(false);
    });

    it('returns the same buffer when there is nothing to remove', () => {
      const input = png(PLTE);
      expect(stripImageMetadata(input, 'image/png')).toBe(input);
    });

    it('drops anything after IEND', () => {
      const input = Buffer.concat([
        png(chunk('tEXt', Buffer.from('a\0b'))),
        Buffer.from('trailing'),
      ]);
      expect(stripImageMetadata(input, 'image/png')).toEqual(png());
    });

    it.each([
      [
        'a chunk longer than the file',
        Buffer.concat([
          PNG_SIG,
          Buffer.from([0, 0, 0xff, 0xff]),
          Buffer.from('tEXt'),
        ]),
      ],
      [
        'a truncated chunk header',
        Buffer.concat([PNG_SIG, Buffer.from([0, 0])]),
      ],
      [
        'no IEND',
        Buffer.concat([PNG_SIG, IHDR, chunk('tEXt', Buffer.from('a\0b'))]),
      ],
      [
        'only a signature and zeros',
        Buffer.concat([PNG_SIG, Buffer.alloc(56)]),
      ],
    ])('leaves a malformed file with %s unchanged', (_, input) => {
      expect(stripImageMetadata(input, 'image/png')).toBe(input);
    });
  });
});
