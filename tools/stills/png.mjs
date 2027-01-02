// Small PNGs for tools/stills.mjs, with Node's zlib only: pixels are { width, height, data }, four bytes each.
//   packed(pixels)      a PNG with a list of at most 256 colors. With more than that the rare ones become the nearest of the others
//   unpacked(file)      its pixels again (only files packed() made)
//   beside(all)         pictures of the same height beside each other
import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const key = (data, i) => (data[i + 3] ? ((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]) >>> 0 : 0);   // (what can't be seen has no color)
const parts = color => [color >>> 24, (color >>> 16) & 255, (color >>> 8) & 255, color & 255];
const apart = (a, b) => { const [p, q] = [parts(a), parts(b)]; return Math.max(...p.map((v, i) => Math.abs(v - q[i]))); };

// The colors that stay: the most frequent first, and none that is hardly another than one that is there already. How much
// "hardly" is grows until there is room for all, but not for the SURE most frequent ones: a wing's orange would go for the sake of the
// fur's brown, and become the nearest red.
const HARDLY = 2, SURE = 64;
function listOf(data) {
  const often = new Map();
  for (let i = 0; i < data.length; i += 4) { const color = key(data, i); often.set(color, (often.get(color) ?? 0) + 1); }
  const all = [...often].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([color]) => color);
  let list = all;
  for (let step = HARDLY; list.length > 256; step++) {
    list = [];
    for (const [i, color] of all.entries()) if (list.every(one => apart(one, color) > (i < SURE ? HARDLY : step))) { list.push(color); if (list.length > 256) break; }
  }
  const to = new Map(list.map((color, i) => [color, i]));
  for (const color of all) if (!to.has(color)) to.set(color, list.reduce((best, one, i) => (apart(one, color) < apart(list[best], color) ? i : best), 0));
  return { list, to };
}

const crc = data => zlib.crc32(data);
function chunk(kind, body) {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0); out.write(kind, 4, 'latin1'); body.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, body.length + 8)) >>> 0, body.length + 8);
  return out;
}
export function packed({ width, height, data }) {
  const { list, to } = listOf(data), head = Buffer.alloc(13), lines = Buffer.alloc((width + 1) * height);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 3, 0, 0, 0], 8);
  for (let y = 0, at = 0; y < height; y++) { lines[at++] = 0; for (let x = 0; x < width; x++) lines[at++] = to.get(key(data, (y * width + x) * 4)); }
  return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('PLTE', Buffer.from(list.flatMap(color => parts(color).slice(0, 3)))), chunk('tRNS', Buffer.from(list.map(color => parts(color)[3]))),
    chunk('IDAT', zlib.deflateSync(lines, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const chunksOf = file => {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error('Not a PNG');
  const found = {};
  for (let at = 8; at < file.length;) { const length = file.readUInt32BE(at), kind = file.toString('latin1', at + 4, at + 8); found[kind] = Buffer.concat([found[kind] ?? Buffer.alloc(0), file.subarray(at + 8, at + 8 + length)]); at += 12 + length; }
  return found;
};
export const sizeOf = file => { const { IHDR } = chunksOf(file); return { width: IHDR.readUInt32BE(0), height: IHDR.readUInt32BE(4) }; };
export function unpacked(file) {
  const { IHDR, PLTE, tRNS, IDAT } = chunksOf(file), width = IHDR.readUInt32BE(0), height = IHDR.readUInt32BE(4), lines = zlib.inflateSync(IDAT), data = new Uint8ClampedArray(width * height * 4);
  if (IHDR[8] !== 8 || IHDR[9] !== 3) throw new Error('Not one of ours');
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const color = lines[y * (width + 1) + 1 + x]; data.set([PLTE[color * 3], PLTE[color * 3 + 1], PLTE[color * 3 + 2], tRNS[color] ?? 255], (y * width + x) * 4); }
  return { width, height, data };
}

export function beside(all) {
  const { height } = all[0], width = all.reduce((sum, one) => sum + one.width, 0), data = new Uint8ClampedArray(width * height * 4);
  let left = 0;
  for (const one of all) { for (let y = 0; y < height; y++) data.set(one.data.subarray(y * one.width * 4, (y + 1) * one.width * 4), (y * width + left) * 4); left += one.width; }
  return { width, height, data };
}
