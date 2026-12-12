/**
 * Final evaluation (IMG): generates the test files the evaluator uploads and the seed script reuses.
 * Usage (from backend/): npm run eval:media
 * Writes to backend/eval-media (git-ignored): valid.jpg, valid.png, doc.pdf, big.jpg (> 5 MB),
 * image-1..6.jpg and airline-logo.png. Uses sharp from the frontend's node_modules (Next.js installs it),
 * so the backend gains no dependency.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';

const OUT = resolve('eval-media');
const frontendRequire = createRequire(resolve('../frontend/package.json'));
// sharp has no types in the backend, so it is described by the little this script uses.
type SharpImage = {
  jpeg(o: { quality: number }): SharpImage;
  png(): SharpImage;
  toFile(path: string): Promise<unknown>;
};
type Sharp = (
  input: Buffer,
  options?: { raw: { width: number; height: number; channels: number } },
) => SharpImage;
const sharp = frontendRequire('sharp') as Sharp;

const PALETTE = [
  ['#0e7490', '#f59e0b'],
  ['#7c3aed', '#fb7185'],
  ['#15803d', '#fde047'],
  ['#b91c1c', '#fdba74'],
  ['#1d4ed8', '#67e8f9'],
  ['#334155', '#f472b6'],
];

function art(index: number, label: string, size = 960): Buffer {
  const [a, b] = PALETTE[index % PALETTE.length];
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 0.625)}">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/>` +
      `<stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
      `<rect width="100%" height="100%" fill="url(#g)"/>` +
      `<circle cx="${size * 0.78}" cy="${size * 0.2}" r="${size * 0.07}" fill="#ffffff" opacity="0.85"/>` +
      `<text x="50%" y="55%" font-family="Arial" font-size="${size * 0.06}" fill="#ffffff" text-anchor="middle">${label}</text>` +
      `</svg>`,
  );
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  for (let i = 1; i <= 6; i++) {
    await sharp(art(i, `Evaluation image ${i}`))
      .jpeg({ quality: 85 })
      .toFile(join(OUT, `image-${i}.jpg`));
  }
  await sharp(art(0, 'valid.jpg'))
    .jpeg({ quality: 85 })
    .toFile(join(OUT, 'valid.jpg'));
  await sharp(art(1, 'valid.png')).png().toFile(join(OUT, 'valid.png'));
  await sharp(art(2, 'AIRLINE', 400))
    .png()
    .toFile(join(OUT, 'airline-logo.png'));
  // Random noise does not compress: a 3000x3000 JPEG of it is well over 5 MB (the GEN-08 limit).
  await sharp(randomBytes(3000 * 3000 * 3), {
    raw: { width: 3000, height: 3000, channels: 3 },
  })
    .jpeg({ quality: 100 })
    .toFile(join(OUT, 'big.jpg'));
  const pdf =
    '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
  writeFileSync(join(OUT, 'doc.pdf'), pdf);
  console.log(`Wrote the evaluation files to ${OUT}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
