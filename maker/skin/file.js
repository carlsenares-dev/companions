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

export const MAX_BYTES = 1024 * 1024;   // 512 x 512 pixels, not packed at all, are 1 MB
export const SKIN_WIDTHS = [64, 128, 256, 512];
// Is this size a skin's? The new layout is square, the old one half as high.
export const isSkinSize = (width, height) => SKIN_WIDTHS.includes(width) && (height === width || height === width / 2);

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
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
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b)) throw new SkinFileError('not-png');
  const damaged = () => new SkinFileError('damaged');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), kept = [bytes.subarray(0, 8)];
  let width = 0, height = 0, kind = 0, palette = 0, clear = false, pixels = false, ended = false;
  for (let at = 8; !ended; ) {
    if (at + 12 > bytes.length) throw damaged();
    const length = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8)), end = at + 12 + length;
    if (end > bytes.length || (at === 8) !== (type === 'IHDR')) throw damaged();
    if (type === 'IHDR') {
      if (length !== 13) throw damaged();
      width = view.getUint32(at + 8); height = view.getUint32(at + 12);
      const [depth, color, packing, filter, interlace] = bytes.subarray(at + 16, at + 21);
      if (!DEPTHS[color]?.includes(depth) || packing || filter || interlace > 1) throw damaged();
      if (!isSkinSize(width, height)) throw new SkinFileError('size');
      kind = color;
    }
    if (type === 'PLTE') {
      if (palette || clear || pixels || !length || length % 3 || length > 768) throw damaged();
      palette = length / 3;
    }
    // Which colors are see-through: one gray, one red, green and blue, or an opacity for each of the palette's
    // first colors. A picture whose pixels have an opacity of their own has no use for it: left out.
    const useless = type === 'tRNS' && kind >= 4;
    if (type === 'tRNS' && !useless) {
      if (clear || pixels || (kind === 3 ? !length || length > palette : length !== (kind === 0 ? 2 : 6))) throw damaged();
      clear = true;
    }
    if (KEEP.has(type) && !useless) kept.push(bytes.subarray(at, end));
    else if (!/^[a-z]/.test(type)) throw damaged();   // a capital: a chunk no reader may skip
    pixels ||= type === 'IDAT';
    ended = type === 'IEND';
    at = end;
  }
  if (!pixels || (kind === 3 && !palette)) throw damaged();
  const png = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
  let n = 0;
  for (const part of kept) { png.set(part, n); n += part.length; }
  return { width, height, png };
}
