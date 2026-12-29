// Cal Watch listing icon generator (no dependencies, Node.js built-ins only).
//
// Why this exists:
//   public/widget/icon.png is a grayscale widget icon (white on black).
//   The Even Hub listing icon has different rules (official CLI docs,
//   "Icon rules"): exactly 24x24 PNG, at most 1 MB, every pixel either
//   fully transparent or opaque #F4F4F4, and visible pixels must form
//   complete 2x2 blocks (raster-order scan; each unconsumed visible pixel
//   needs visible neighbours right, below and below-right).
//   Passing the widget icon to `evenhub update --icon` therefore fails
//   with "icon pixel (0, 0) is #000000; ...".
//
// This script redraws the same calendar motif under the listing rules:
// black becomes transparent, white becomes opaque #F4F4F4, and the two
// 2x1 marks in the header row are extended one row down (4 pixels) so
// every visible pixel belongs to a complete 2x2 block. The right header
// mark also moves 1px left (columns 16-17 -> 15-16): in the widget icon
// it sat 1px right of the mirror image of the left mark (columns 7-8),
// so the listing icon is exactly left-right symmetric. Nothing else moves.
//
// Usage (from the repository root):
//   node scripts/make-listing-icon.mjs
//   evenhub update --icon assets/icon-listing.png --package-id com.syamcs.calwatch
//
// The icon is listing metadata only; it is not part of the .ehpk, so
// regenerating or updating it needs no version bump, pack or upload.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// '#' = opaque #F4F4F4, '.' = fully transparent.
const ROWS = [
  '........................',
  '........................',
  '.......##......##.......',
  '.......##......##.......',
  '..####################..',
  '..####################..',
  '..##...##......##...##..',
  '..##...##......##...##..',
  '..##................##..',
  '..####################..',
  '..####################..',
  '..##................##..',
  '..##................##..',
  '..##..##...##...##..##..',
  '..##..##...##...##..##..',
  '..##................##..',
  '..##................##..',
  '..##..##...##...##..##..',
  '..##..##...##...##..##..',
  '..##................##..',
  '..####################..',
  '..####################..',
  '........................',
  '........................',
];

const SIZE = 24;

function validate(rows) {
  if (rows.length !== SIZE || rows.some((row) => row.length !== SIZE)) {
    throw new Error(`icon pattern must be ${SIZE}x${SIZE}`);
  }
  const visible = rows.map((row) => [...row].map((ch) => ch === '#'));
  const consumed = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!visible[y][x] || consumed[y][x]) continue;
      const complete =
        x + 1 < SIZE &&
        y + 1 < SIZE &&
        visible[y][x + 1] &&
        visible[y + 1][x] &&
        visible[y + 1][x + 1];
      if (!complete) {
        throw new Error(`incomplete 2x2 block starting at (${x}, ${y})`);
      }
      consumed[y][x] = consumed[y][x + 1] = true;
      consumed[y + 1][x] = consumed[y + 1][x + 1] = true;
    }
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(rows) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0); // width
  ihdr.writeUInt32BE(SIZE, 4); // height
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  // compression, filter, interlace stay 0.

  const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
  let offset = 0;
  for (const row of rows) {
    raw[offset++] = 0; // filter: none
    for (const ch of row) {
      if (ch === '#') {
        raw[offset++] = 0xf4;
        raw[offset++] = 0xf4;
        raw[offset++] = 0xf4;
        raw[offset++] = 0xff;
      } else {
        offset += 4; // fully transparent (0, 0, 0, 0)
      }
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

validate(ROWS);
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(repoRoot, 'assets', 'icon-listing.png');
mkdirSync(dirname(outPath), { recursive: true });
const png = encodePng(ROWS);
writeFileSync(outPath, png);
console.log(`wrote ${outPath} (${png.length} bytes, ${SIZE}x${SIZE})`);
console.log('next: evenhub update --icon assets/icon-listing.png --package-id com.syamcs.calwatch');
