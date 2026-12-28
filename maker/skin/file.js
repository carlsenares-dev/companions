// Checks a file someone picked before anything decodes it, and gives back a PNG with only what's
// needed to draw it. Pure: bytes in, bytes out, nothing from Node or the browser.
//
// In this order, each step reading only what the one before made sure is there: the size in bytes,
// the PNG signature, width and height from the header, then the chunks. Nothing is unpacked here, but the
// size in pixels is known and small afterwards. (The packed pixels can still hold far more than that: a
// decoder has to stop at the size, as unpack() in png.js does.) Only the chunks that hold the picture go on (header, palette, transparency, pixels):
// left out are color profiles and gamma (a browser would shift the colors by them), animation (the
// still picture stays), text, and anything after the end; what's left out isn't looked at, so damage
// there doesn't matter.
import { crc32, isPng } from './png.js';

export const MAX_BYTES = 1024 * 1024;   // 512 x 512 pixels, not packed at all, are 1 MB
export const SKIN_WIDTHS = [64, 128, 256, 512];
// Is this size a skin's? The new layout is square, the old one half as high.
export const isSkinSize = (width, height) => SKIN_WIDTHS.includes(width) && (height === width || height === width / 2);

const KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);
const DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };   // by color type

// What can be wrong with a file: a code for the page, and a sentence for the person who picked it.
export const PROBLEMS = {
  'too-big': 'This file is too big for a skin: 1 MB is the most.',
  'not-png': "This isn't a PNG picture. A skin is a PNG file.",
  size: "This picture doesn't have the size of a skin, which is 64 x 64 pixels.",
  damaged: "This file is damaged, so it can't be opened.",
};
export class SkinFileError extends Error {
  constructor(code) { super(PROBLEMS[code]); this.name = 'SkinFileError'; this.code = code; }
}

// bytes: a Uint8Array. Returns { width, height, png }; throws a SkinFileError whose code is one of
// PROBLEMS ("size": a fine PNG, but not a skin's size, so it can still be a picture).
export function checkSkinFile(bytes) {
  if (bytes.length > MAX_BYTES) throw new SkinFileError('too-big');
  if (!isPng(bytes)) throw new SkinFileError('not-png');
  const kept = [bytes.subarray(0, 8)];
  const size = pngSize(bytes, { kept, checkSize(w, h) { if (!isSkinSize(w, h)) throw new SkinFileError('size'); } });
  if (!size) throw new SkinFileError('damaged');
  const png = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
  let n = 0;
  for (const part of kept) { png.set(part, n); n += part.length; }
  return { width: size[0], height: size[1], png };
}

// After the signature, for pictures and skins alike. Only a skin needs a copy without the extras.
// [width, height, end] or null for damage. With only the beginning of a file, check just the header.
export function pngSize(bytes, { kept, checkSize, headerOnly }) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, kind = 0, palette = 0, clear = false, pixels = false, ended = false;
  let at = 8;
  while (!ended) {
    if (at + 12 > bytes.length) return null;
    const length = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8)), end = at + 12 + length;
    if (end > bytes.length || (at === 8) !== (type === 'IHDR')) return null;
    if (type === 'IHDR') {
      if (length !== 13) return null;
      width = view.getUint32(at + 8); height = view.getUint32(at + 12);
      const [depth, color, packing, filter, interlace] = bytes.subarray(at + 16, at + 21);
      if (!DEPTHS[color]?.includes(depth) || packing || filter || interlace > 1 || !width || !height) return null;
      checkSize(width, height);
      kind = color;
    }
    if (type === 'PLTE') {
      if (palette || clear || pixels || !length || length % 3 || length > 768) return null;
      palette = length / 3;
    }
    // Which colors are see-through: one gray, one red, green and blue, or an opacity for each of the palette's
    // first colors. A picture whose pixels have an opacity of their own has no use for it: left out.
    const useless = type === 'tRNS' && kind >= 4;
    if (type === 'tRNS' && !useless) {
      if (clear || pixels || (kind === 3 ? !length || length > palette : length !== (kind === 0 ? 2 : 6))) return null;
      clear = true;
    }
    if (KEEP.has(type) && !useless) {
      if (crc32(bytes.subarray(at + 4, end - 4)) !== view.getUint32(end - 4)) return null;
      if (headerOnly) return [width, height];
      kept?.push(bytes.subarray(at, end));
    } else if (!/^[a-z]/.test(type)) return null;   // a capital: a chunk no reader may skip
    pixels ||= type === 'IDAT';
    ended = type === 'IEND';
    at = end;
  }
  return pixels && (kind !== 3 || palette) ? [width, height, at] : null;
}
