// Reads and writes PNG pictures, the same way in every browser and in Node, down to the last pixel.
//
// Why not the browser's own decoder and canvas: a canvas keeps colors multiplied by their opacity, so
// half see-through pixels come back a little changed and the color under an erased pixel is lost, and
// a skin needs both (the game draws an erased pixel of the first layer in its color). A skin that was
// saved has to give the same companion when it's opened again, on any machine. The unpacking and
// packing itself is the platform's (DecompressionStream and CompressionStream: Safari 16.4, Chrome
// 80, Node 18), so there's nothing to install.
//
// Pictures are { width, height, data }, data four bytes a pixel (red, green, blue, opacity), as in a
// canvas's ImageData.

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
export const isPng = bytes => SIGNATURE.every((b, i) => bytes[i] === b);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };   // by color type
// An interlaced picture comes in seven smaller ones: where each starts and how far apart its pixels are.
const WHOLE = [[0, 0, 1, 1]], PASSES = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = bytes => { let c = 0xFFFFFFFF; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

const viewOf = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
function joined(parts) {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let n = 0;
  for (const p of parts) { all.set(p, n); n += p.length; }
  return all;
}

// Unpacks `size` bytes and stops there: a small file can hold a gigabyte of zeros, and what comes after the
// picture (padding, a wrong checksum) doesn't matter. Browsers unpack all of what they're given at once before
// they hand any of it over, so it's given a slice at a time: 1 KB can become 1 MB at most.
const SLICE = 1024, AHEAD = 65 * SLICE;
async function unpack(bytes, size, fine = Infinity) {
  const stream = new DecompressionStream('deflate'), writer = stream.writable.getWriter(), reader = stream.readable.getReader();
  const out = new Uint8Array(size);
  let at = 0, n = 0;
  (async () => {
    while (at < bytes.length) { const from = at; at = from < fine ? Math.min(from + SLICE, fine) : from + 1; await writer.write(bytes.subarray(from, at)); }
    await writer.close();
  })().catch(() => {});   // (what goes wrong here shows when reading, or doesn't matter any more)
  try {
    while (n < size) {
      const { done, value } = await reader.read();
      if (done) break;
      out.set(value.subarray(0, size - n), n);
      n = Math.min(size, n + value.length);
    }
  } catch { /* What came before the damage may be all of it. */ }
  reader.cancel().catch(() => {});
  if (n === size) return out;
  // Damage in a slice takes the good bytes before it along. Once more, now byte by byte from a little before
  // the place it had got to (Node takes up to 64 slices ahead of what it has unpacked).
  if (fine === Infinity) return unpack(bytes, size, Math.max(0, at - AHEAD));
  throw new Error('Fewer pixels than its size says');
}
async function pack(bytes) {
  const stream = new CompressionStream('deflate'), writer = stream.writable.getWriter(), reader = stream.readable.getReader(), parts = [];
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return joined(parts);
    parts.push(value);
  }
}

// png: a file that checkSkinFile() (file.js) let through, so its header and chunks are sound and it's
// small. Throws if what's inside is damaged. Returns a promise for the picture.
export async function decodePng(png) {
  const parts = {}, view = viewOf(png);
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at), type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (crc32(png.subarray(at + 4, at + 8 + length)) !== view.getUint32(at + 8 + length)) throw new Error('A checksum is wrong');
    (parts[type] ||= []).push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const head = viewOf(parts.IHDR[0]), width = head.getUint32(0), height = head.getUint32(4), depth = head.getUint8(8), kind = head.getUint8(9);
  const n = CHANNELS[kind], bits = n * depth, step = Math.max(1, bits >> 3), palette = parts.PLTE?.[0], see = parts.tRNS?.[0];
  const passes = (head.getUint8(12) ? PASSES : WHOLE).map(([x0, y0, dx, dy]) => ({ x0, y0, dx, dy, w: Math.ceil((width - x0) / dx), h: Math.ceil((height - y0) / dy) }))
    .filter(p => p.w > 0 && p.h > 0).map(p => ({ ...p, line: Math.ceil((p.w * bits) / 8) }));
  const size = passes.reduce((sum, p) => sum + (p.line + 1) * p.h, 0);
  const raw = await unpack(joined(parts.IDAT), size);

  const data = new Uint8ClampedArray(width * height * 4);
  // The color that means see-through in a picture without opacity of its own, a number per channel.
  const hole = kind !== 3 && see ? Array.from({ length: see.length >> 1 }, (_, i) => (see[i * 2] << 8) | see[i * 2 + 1]) : null;
  let from = 0;
  for (const { x0, y0, dx, dy, w, h, line } of passes) {
    let above = new Uint8Array(line);
    for (let y = 0; y < h; y++) {
      const filter = raw[from], row = raw.subarray(from + 1, from + 1 + line);
      if (filter > 4) throw new Error('A row is damaged');
      from += line + 1;
      // Each byte is stored as its difference from the one before it, above it, or both.
      for (let i = 0; i < line; i++) {
        const a = i >= step ? row[i - step] : 0, b = above[i], c = i >= step ? above[i - step] : 0, p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        row[i] += [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      }
      above = row;
      // The number in the row at place i, as stored, and as 0 to 255.
      const stored = i => (depth === 16 ? (row[i * 2] << 8) | row[i * 2 + 1] : depth === 8 ? row[i] : (row[(i * depth) >> 3] >> (8 - depth - ((i * depth) & 7))) & ((1 << depth) - 1));
      const value = i => (depth === 16 ? row[i * 2] : depth === 8 ? row[i] : Math.round((stored(i) * 255) / ((1 << depth) - 1)));
      for (let x = 0; x < w; x++) {
        const o = ((y0 + y * dy) * width + x0 + x * dx) * 4, i = x * n;
        // (A color number past the end of the palette is black.)
        if (kind === 3) { const v = stored(i); data.set([palette[v * 3] ?? 0, palette[v * 3 + 1] ?? 0, palette[v * 3 + 2] ?? 0, see?.[v] ?? 255], o); continue; }
        const gray = kind === 0 || kind === 4, a = kind === 4 || kind === 6 ? value(i + n - 1) : hole && hole.every((v, k) => stored(i + k) === v) ? 0 : 255;
        data.set(gray ? [value(i), value(i), value(i), a] : [value(i), value(i + 1), value(i + 2), a], o);
      }
    }
  }
  return { width, height, data };
}

// One chunk of a file, with its checksum.
export function chunk(type, body = new Uint8Array(0)) {
  const out = new Uint8Array(12 + body.length), view = viewOf(out);
  view.setUint32(0, body.length);
  out.set([...type].map(ch => ch.charCodeAt(0)), 4);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

// A promise for a picture as a PNG file, every pixel as it is, the see-through ones' colors too.
export async function encodePng({ width, height, data }) {
  const head = new Uint8Array(13), raw = new Uint8Array((width * 4 + 1) * height), view = viewOf(head);
  view.setUint32(0, width); view.setUint32(4, height); head.set([8, 6, 0, 0, 0], 8);   // 8 bits a channel, with opacity
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return joined([new Uint8Array(SIGNATURE), chunk('IHDR', head), chunk('IDAT', await pack(raw)), chunk('IEND')]);
}
