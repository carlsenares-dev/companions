// The app's icons, all from one drawing: Bit, the app's face, with a pixel popping off its corner
// (its scatter move) so that even its one-color silhouette is its own. ART below is that drawing,
// 16 x 16; its colors are Bit's own (companions/bit/design.json).
//
//   node scripts/icons.mjs              writes every icon: src-tauri/icons/ (icon.png, the PNG sizes,
//                                       icon.ico and icon.icns) and the website's web/demo/favicon.svg
//   node scripts/icons.mjs --template   prints the menu bar's template art for src-tauri/src/macos/mod.rs
//
// Every size is the drawing scaled by a whole number with nearest neighbour (so it stays sharp
// pixel art), centered on a clear square: up to 64 px as big as fits, larger ones with a margin
// (macOS app icons a wider one, like the others in the Dock). icon.ico has an entry for every small
// icon size Windows uses (16 to 48: the tray picks the one for the screen's scale, tray.rs), all
// PNG-compressed. `npm test` checks that the files match this drawing (tests/icons.test.mjs).

import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESKTOP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = resolve(DESKTOP, '..');

// Bit, standing, with a pixel popping off its top corner: letters of its palette, K its eyes, W the
// shine in them.
export const ART = [
  '...............L',
  '.............LB.',
  '.............BB.',
  '..LLLLLLLL......',
  '.LHHLLBBBBB.....',
  'LLHBBBBBBBBBBD..',
  'LBBBBBBBBBBBBD..',
  'LBBBBBBBBBBBBD..',
  'LBBWKBBBBWKBBD..',
  'LBBKKBBBBKKBBD..',
  'LBBKKBBBBKKBBD..',
  'LBpBBBmmBBBpBD..',
  'BBBBBBBBBBBBBD..',
  'BBBBBBBBBBBBDD..',
  '.DDDDDDDDDDDD...',
  '..dddddddddd....',
];
// What the one-color template leaves clear, so its face shows: its eyes and mouth.
const HOLES = new Set(['K', 'W', 'm']);

// Its colors, as [r, g, b]: Bit's palette, its eyes' color and their shine.
export function palette() {
  const bit = JSON.parse(readFileSync(join(ROOT, 'companions/bit/design.json'), 'utf8')).body;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const colors = Object.fromEntries(Object.entries(bit.palette).map(([k, h]) => [k, hex(h)]));
  return { ...colors, K: hex(bit.eyes.color), W: hex(bit.eyes.white ?? '#FFFFFF') };
}

// How many screen pixels each of its pixels gets at `size`: up to 64, as many as fit; above that
// a margin all round (`fill`: how much of the square it may take).
const scaleFor = (size, fill) => Math.max(1, Math.floor((size <= 64 ? size : size * fill) / 16));

// The icon at `size` x `size` as RGBA bytes, clear around it.
export function pixels(size, fill = 7 / 8, colors = palette()) {
  const k = scaleFor(size, fill), off = Math.floor((size - 16 * k) / 2), rgba = Buffer.alloc(size * size * 4);
  ART.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    for (let y = off + r * k; y < off + (r + 1) * k; y++) {
      for (let x = off + c * k; x < off + (c + 1) * k; x++) {
        rgba.set([...colors[ch], 255], (y * size + x) * 4);
      }
    }
  }));
  return rgba;
}

// ---------- files ----------
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const head = Buffer.alloc(8), tail = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0); head.write(type, 4, 'ascii');
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

// A PNG of RGBA bytes (8 bits per channel, no filtering: rows start with filter byte 0).
export function png(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// An .ico with a PNG for each size (Windows Vista and later read PNG entries).
export function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map(i => i.data)]);
}

// An .icns of PNG entries: [type, data] (icp4 16 px, ic07 128, ic10 512@2x and so on).
export function icns(entries) {
  const parts = entries.map(([type, data]) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'ascii'); head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const head = Buffer.alloc(8), length = 8 + parts.reduce((n, p) => n + p.length, 0);
  head.write('icns', 0, 'ascii'); head.writeUInt32BE(length, 4);
  return Buffer.concat([head, ...parts]);
}

// The favicon: the drawing as crisp squares, a path per color.
export function svg(colors = palette()) {
  const hex = ([r, g, b]) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  const paths = new Map();
  ART.forEach((row, r) => {
    for (let c = 0; c < row.length;) {
      const ch = row[c];
      let end = c + 1;
      while (end < row.length && row[end] === ch) end++;
      if (ch !== '.') paths.set(ch, (paths.get(ch) || '') + `M${c} ${r}h${end - c}v1h-${end - c}z`);
      c = end;
    }
  });
  const body = [...paths].map(([ch, d]) => `  <path fill="${hex(colors[ch])}" d="${d}"/>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">\n${body}\n</svg>\n`;
}

// The menu bar's template image (one color, macOS colors it): '#' where the drawing is, clear at
// its eyes and mouth.
export const template = () => ART.map(row => [...row].map(ch => (ch === '.' || HOLES.has(ch) ? '.' : '#')).join(''));

// What each file holds. The PNGs and the .ico entries fill their square as `pixels` does, the
// .icns ones leave the Dock's wider margin (MAC_FILL); each .icns entry is [type, size].
export const ICONS = 'desktop/src-tauri/icons';
export const PNGS = { 'icon.png': 1024, '32x32.png': 32, '128x128.png': 128, '128x128@2x.png': 256 };
export const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
export const ICNS = [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024],
  ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]];
export const MAC_FILL = 0.8;
export const FAVICON = 'web/demo/favicon.svg';

// Every file, as [path from the repo root, bytes].
export function files() {
  const colors = palette(), image = (size, fill) => png(size, size, pixels(size, fill, colors));
  return [
    ...Object.entries(PNGS).map(([name, size]) => [`${ICONS}/${name}`, image(size)]),
    [`${ICONS}/icon.ico`, ico(ICO_SIZES.map(size => ({ size, data: image(size) })))],
    [`${ICONS}/icon.icns`, icns(ICNS.map(([type, size]) => [type, image(size, MAC_FILL)]))],
    [FAVICON, Buffer.from(svg(colors))],
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--template')) {
    console.log(template().map(row => `    "${row}",`).join('\n'));
  } else {
    for (const [path, bytes] of files()) {
      writeFileSync(join(ROOT, path), bytes);
      console.log(`${path} (${bytes.length} bytes)`);
    }
  }
}
