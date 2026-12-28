// Untidy PNGs, made by hand: each has a name that says what is odd in it.
import { deflateSync } from 'node:zlib';
import { chunk } from '../maker/skin/png.js';
const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), CH = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b; };
const ihdr = (w, h, depth, color, lace = 0, pack = 0, filt = 0) => chunk('IHDR', Buffer.concat([u32(w), u32(h), Buffer.from([depth, color, pack, filt, lace])]));
// rows of pixels: a ball on a ground, value by function (x, y, channel) in 0..max
function raw(w, h, depth, color, lace = 0) {
  const n = CH[color], max = 2 ** depth - 1, passes = lace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]], rows = [];
  const value = (x, y, c) => {
    const isIn = Math.hypot(x - w / 2, y - h / 2) < Math.min(w, h) / 2.5, eye = Math.hypot(x - w * .4, y - h * .4) < w / 14 || Math.hypot(x - w * .6, y - h * .4) < w / 14;
    if (color === 3) return Math.min(max, eye ? 2 : isIn ? 1 : 0);
    if ((n === 4 && c === 3) || (n === 2 && c === 1)) return isIn ? max : 0;
    return Math.round(max * (eye ? .1 : isIn ? [.8, .4, .3][c] ?? .8 : [.1, .9, .5][c] ?? .1));
  };
  for (const [x0, y0, dx, dy] of passes) for (let y = y0; y < h; y += dy) {
    const cols = []; for (let x = x0; x < w; x += dx) cols.push(x);
    if (!cols.length) continue;
    const row = Buffer.alloc(1 + Math.ceil(cols.length * n * depth / 8));
    let bit = 8;
    for (const x of cols) for (let c = 0; c < n; c++) { const v = value(x, y, c); if (depth === 16) row.writeUInt16BE(v, bit >> 3); else row[bit >> 3] |= v << (8 - depth - (bit & 7)); bit += depth; }
    rows.push(row);
  }
  return deflateSync(Buffer.concat(rows));
}
const pal = n => Buffer.from(Array.from({ length: n }, (_, i) => [[20, 230, 130], [220, 90, 70], [20, 20, 30], [255, 255, 255]][i] ?? [i, i, i]).flat());
const END = chunk('IEND'), join = (...p) => Buffer.concat([SIG, ...p]);
const badCrc = (c, to) => { const d = Buffer.from(c); if (to === undefined) d[d.length - 1] ^= 1; else d.writeUInt32BE(to, d.length - 4); return d; };
export const all = {};
const W = 64, H = 64, R = (d, c, l) => chunk('IDAT', raw(W, H, d, c, l));
// plain ones, all kinds
for (const [c, ds] of Object.entries({ 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] })) for (const d of ds) for (const l of [0, 1]) all[`ok-kind${c}-bits${d}${l ? '-laced' : ''}`] = join(ihdr(W, H, d, +c, l), ...(+c === 3 ? [chunk('PLTE', pal(Math.min(4, 2 ** d)))] : []), R(d, +c, l), END);
const p8 = (trns, n = 4, after = []) => join(ihdr(W, H, 8, 3), chunk('PLTE', pal(n)), ...(trns ? [chunk('tRNS', Buffer.from(trns))] : []), R(8, 3), ...after, END);
all['trns-short'] = p8([0]);
all['trns-longer-than-palette'] = p8([0, ...Array(255).fill(255)]);
all['trns-one-longer'] = p8([0, 255, 255, 255, 255]);
all['trns-empty'] = p8([]);
all['trns-before-palette'] = join(ihdr(W, H, 8, 3), chunk('tRNS', Buffer.from([0])), chunk('PLTE', pal(4)), R(8, 3), END);
all['trns-after-pixels'] = join(ihdr(W, H, 8, 3), chunk('PLTE', pal(4)), R(8, 3), chunk('tRNS', Buffer.from([0])), END);
all['trns-twice'] = join(ihdr(W, H, 8, 3), chunk('PLTE', pal(4)), chunk('tRNS', Buffer.from([0])), chunk('tRNS', Buffer.from([0])), R(8, 3), END);
all['trns-bad-crc'] = join(ihdr(W, H, 8, 3), chunk('PLTE', pal(4)), badCrc(chunk('tRNS', Buffer.from([0]))), R(8, 3), END);
all['palette-larger-than-depth'] = join(ihdr(W, H, 2, 3), chunk('PLTE', pal(256)), R(2, 3), END);
all['palette-larger-than-depth-trns'] = join(ihdr(W, H, 2, 3), chunk('PLTE', pal(256)), chunk('tRNS', Buffer.alloc(256, 255)), R(2, 3), END);
all['palette-twice'] = join(ihdr(W, H, 8, 3), chunk('PLTE', pal(4)), chunk('PLTE', pal(4)), R(8, 3), END);
all['palette-bad-crc'] = join(ihdr(W, H, 8, 3), badCrc(chunk('PLTE', pal(4))), R(8, 3), END);
all['palette-not-by-three'] = join(ihdr(W, H, 8, 3), chunk('PLTE', Buffer.concat([pal(4), Buffer.from([1])])), R(8, 3), END);
all['palette-missing'] = join(ihdr(W, H, 8, 3), R(8, 3), END);
all['rgb-with-palette'] = join(ihdr(W, H, 8, 2), chunk('PLTE', pal(4)), R(8, 2), END);
all['rgba-with-palette'] = join(ihdr(W, H, 8, 6), chunk('PLTE', pal(4)), R(8, 6), END);
all['rgba-with-empty-palette'] = join(ihdr(W, H, 8, 6), chunk('PLTE'), R(8, 6), END);
all['rgb-with-odd-palette'] = join(ihdr(W, H, 8, 2), chunk('PLTE', Buffer.from([1, 2, 3, 4])), R(8, 2), END);
all['rgba-palette-after-pixels'] = join(ihdr(W, H, 8, 6), R(8, 6), chunk('PLTE', pal(4)), END);
all['gray-with-palette'] = join(ihdr(W, H, 8, 0), chunk('PLTE', pal(4)), R(8, 0), END);
all['rgb-trns'] = join(ihdr(W, H, 8, 2), chunk('tRNS', Buffer.from([0, 26, 0, 230, 0, 128])), R(8, 2), END);
all['rgb-trns-three-bytes'] = join(ihdr(W, H, 8, 2), chunk('tRNS', Buffer.from([26, 230, 128])), R(8, 2), END);
all['rgb-trns-long'] = join(ihdr(W, H, 8, 2), chunk('tRNS', Buffer.alloc(256, 255)), R(8, 2), END);
all['rgb-trns-then-palette'] = join(ihdr(W, H, 8, 2), chunk('tRNS', Buffer.from([0, 26, 0, 230, 0, 128])), chunk('PLTE', pal(4)), R(8, 2), END);
all['gray-trns-one-byte'] = join(ihdr(W, H, 8, 0), chunk('tRNS', Buffer.from([26])), R(8, 0), END);
all['rgba-trns'] = join(ihdr(W, H, 8, 6), chunk('tRNS', Buffer.from([1, 2])), R(8, 6), END);
const full = join(ihdr(W, H, 8, 6), R(8, 6), END);
all['no-iend'] = full.subarray(0, -12);
all['iend-without-crc'] = full.subarray(0, -4);
all['iend-cut-by-one'] = full.subarray(0, -1);
all['iend-only-length'] = full.subarray(0, -8);
all['iend-bad-crc'] = join(ihdr(W, H, 8, 6), R(8, 6), badCrc(END));
all['iend-zero-crc'] = join(ihdr(W, H, 8, 6), R(8, 6), badCrc(END, 0));
all['iend-has-bytes'] = join(ihdr(W, H, 8, 6), R(8, 6), chunk('IEND', Buffer.from([1, 2])));
all['zeros-for-iend'] = Buffer.concat([full.subarray(0, -12), Buffer.alloc(64)]);
all['words-after-iend'] = Buffer.concat([full, Buffer.from('some words that came along')]);
all['zeros-after-iend'] = Buffer.concat([full, Buffer.alloc(4096)]);
all['second-png-after-iend'] = Buffer.concat([full, p8([0])]);
all['idat-bad-crc'] = join(ihdr(W, H, 8, 6), badCrc(R(8, 6)), END);
all['idat-zero-crc'] = join(ihdr(W, H, 8, 6), badCrc(R(8, 6), 0), END);
all['every-crc-zero'] = join(badCrc(ihdr(W, H, 8, 6), 0), badCrc(R(8, 6), 0), badCrc(END, 0));
all['ihdr-bad-crc'] = join(badCrc(ihdr(W, H, 8, 6)), R(8, 6), END);
const z = raw(W, H, 8, 6);
all['idat-many'] = join(ihdr(W, H, 8, 6), ...Array.from({ length: Math.ceil(z.length / 50) }, (_, i) => chunk('IDAT', z.subarray(i * 50, i * 50 + 50))), END);
all['idat-empty-ones'] = join(ihdr(W, H, 8, 6), chunk('IDAT'), chunk('IDAT', z), chunk('IDAT'), END);
all['idat-parted-by-text'] = join(ihdr(W, H, 8, 6), chunk('IDAT', z.subarray(0, 100)), chunk('tEXt', Buffer.from('a\0b')), chunk('IDAT', z.subarray(100)), END);
all['idat-no-adler'] = join(ihdr(W, H, 8, 6), chunk('IDAT', z.subarray(0, -4)), END);
all['idat-bad-adler'] = join(ihdr(W, H, 8, 6), chunk('IDAT', Buffer.concat([z.subarray(0, -4), Buffer.alloc(4)])), END);
all['idat-more-behind'] = join(ihdr(W, H, 8, 6), chunk('IDAT', Buffer.concat([z, Buffer.alloc(40)])), END);
all['late-text'] = join(ihdr(W, H, 8, 6), R(8, 6), chunk('tEXt', Buffer.from('Software\0x')), chunk('eXIf', Buffer.from('MM\0*\0\0\0\x08\0\0\0\0\0\0', 'latin1')), chunk('tIME', Buffer.from([7, 234, 12, 28, 5, 0, 0])), END);
all['text-bad-crc'] = join(ihdr(W, H, 8, 6), badCrc(chunk('tEXt', Buffer.from('a\0b'))), R(8, 6), END);
all['unknown-small-chunks'] = join(ihdr(W, H, 8, 6), chunk('vpAg', Buffer.alloc(9)), chunk('mkBS', Buffer.alloc(200)), chunk('prVW', Buffer.alloc(50)), R(8, 6), chunk('iDOT', Buffer.alloc(28)), END);
all['unknown-capital-chunk'] = join(ihdr(W, H, 8, 6), chunk('Junk', Buffer.alloc(9)), R(8, 6), END);
all['apng'] = join(ihdr(W, H, 8, 6), chunk('acTL', Buffer.concat([u32(2), u32(0)])), chunk('fcTL', Buffer.concat([u32(0), u32(W), u32(H), u32(0), u32(0), Buffer.from([0, 10, 0, 100, 0, 0])])), R(8, 6),
  chunk('fcTL', Buffer.concat([u32(1), u32(W), u32(H), u32(0), u32(0), Buffer.from([0, 10, 0, 100, 0, 0])])), chunk('fdAT', Buffer.concat([u32(2), z])), END);
all['cgbi'] = join(chunk('CgBI', Buffer.from([0x50, 0, 0x20, 2])), ihdr(W, H, 8, 6), chunk('IDAT', z.subarray(2, -4)), END);
all['compress-one'] = join(ihdr(W, H, 8, 6, 0, 1), R(8, 6), END);
// (cut off: a larger noisy one, as a download that broke off)
{ const w = 300, h = 300, r = Buffer.alloc((w * 4 + 1) * h); let s = 1; for (let i = 0; i < r.length; i++) r[i] = i % (w * 4 + 1) === 0 ? 0 : (i % 4 === 0 ? 255 : (s = (s * 16807) % 2147483647) & 255);
  const d = deflateSync(r), f = join(ihdr(w, h, 8, 6), ...Array.from({ length: Math.ceil(d.length / 8192) }, (_, i) => chunk('IDAT', d.subarray(i * 8192, (i + 1) * 8192))), END);
  for (const part of [.5, .9, .99, .999]) all[`cut-at-${part}`] = f.subarray(0, Math.floor(f.length * part)); all['noise-whole'] = f; }
// skins, 64 x 32 and with a palette
all['skin-64x32-rgba'] = join(ihdr(64, 32, 8, 6), chunk('IDAT', raw(64, 32, 8, 6)), END);
all['skin-64x32-palette-trns-long'] = join(ihdr(64, 32, 8, 3), chunk('PLTE', pal(4)), chunk('tRNS', Buffer.from([0, ...Array(255).fill(255)])), chunk('IDAT', raw(64, 32, 8, 3)), END);
