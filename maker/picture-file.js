// From the file of a picture somebody dropped or picked to its pixels, for picture.js.
//
//   const { picture, refused } = await openPicture(file);     // file: a File or a Blob
//   if (refused) ...                                          // { code, text }: one of PROBLEMS
//
// What kind of picture it is and how large is read from its first bytes here, before anything decodes it: a small file can
// say it's 60,000 pixels wide, and a decoder makes room for all of them. Then the browser decodes it. Nothing leaves the page.
// (A player skin is a PNG with the size of one, isSkinSize in skin/file.js: who opens a file asks that first, with checkPicture.)

const MB = 1024 * 1024;
export const LIMITS = { bytes: 20 * MB, pixels: 24e6, side: 10000, wait: 10000 };   // 24 million pixels are 96 MB decoded; wait in milliseconds
export const AT_ONCE = 2048;                                   // pixels a side a picture is read with: a larger one is made smaller first
const HEAD = MB;                                               // how much of a file is looked at for its size

export const PROBLEMS = {
  'not-picture': "This isn't a picture that can be opened here: PNG, JPEG, WebP and GIF can.",
  'too-big': 'This file is too big: 20 MB is the most.',
  'too-large': 'This picture has too many pixels: 24 million are the most, and 10,000 on a side.',
  damaged: "This file is damaged, so it can't be opened.",
  slow: 'This picture took too long to open.',
};
export class PictureFileError extends Error {
  constructor(code) { super(PROBLEMS[code]); this.name = 'PictureFileError'; this.code = code; }
}

// ---------- what its first bytes say ----------
const startsWith = (bytes, at, text) => [...text].every((ch, i) => bytes[at + i] === ch.charCodeAt(0));
const viewOf = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
// (A DataView throws past its end: a file that ends too early.)
const KINDS = [
  { kind: 'png', is: bytes => startsWith(bytes, 0, '\u0089PNG\r\n\u001a\n'), size(view, bytes) {
    if (view.getUint32(8) !== 13 || !startsWith(bytes, 12, 'IHDR')) return null;
    return [view.getUint32(16), view.getUint32(20)];
  } },
  { kind: 'jpeg', is: bytes => startsWith(bytes, 0, '\u00ff\u00d8\u00ff'), size: jpegSize },
  { kind: 'gif', is: bytes => startsWith(bytes, 0, 'GIF87a') || startsWith(bytes, 0, 'GIF89a'), size: view => [view.getUint16(6, true), view.getUint16(8, true)] },
  { kind: 'webp', is: bytes => startsWith(bytes, 0, 'RIFF') && startsWith(bytes, 8, 'WEBP'), size: webpSize },
];
// Its first frame's header: C0 to CF, but for the three that are something else. Before it come tables, its camera's notes and a small
// preview, each with its length.
function jpegSize(view) {
  for (let at = 2; at < HEAD;) {
    if (view.getUint8(at) !== 0xff) return null;
    const mark = view.getUint8(at + 1);
    if (mark === 0xff) { at++; continue; }                     // (any number of these may stand before one)
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return [view.getUint16(at + 7), view.getUint16(at + 5)];
    if (mark === 0xd9 || mark === 0xda) return null;           // (its end, or its pixels, without one)
    if (mark === 0x01 || (mark >= 0xd0 && mark <= 0xd8)) { at += 2; continue; }   // (these have no length)
    const length = view.getUint16(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}
function webpSize(view, bytes) {
  const three = at => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  if (startsWith(bytes, 12, 'VP8X')) return [three(24) + 1, three(27) + 1];
  if (startsWith(bytes, 12, 'VP8L')) { if (view.getUint8(20) !== 0x2f) return null; const bits = view.getUint32(21, true); return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]; }
  if (startsWith(bytes, 12, 'VP8 ')) return startsWith(bytes, 23, '\u009d\u0001\u002a') ? [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff] : null;
  return null;
}

// bytes: the file, or its first 1 MB, a Uint8Array; length: how long all of it is. Returns { kind, width, height } as the file
// says them (a photo can be lying on its side), or throws a PictureFileError.
export function checkPicture(bytes, length = bytes.length) {
  if (length > LIMITS.bytes) throw new PictureFileError('too-big');
  const found = KINDS.find(({ is }) => is(bytes));
  if (!found) throw new PictureFileError('not-picture');
  let size = null;
  try { size = found.size(viewOf(bytes), bytes); } catch (err) { if (!(err instanceof RangeError)) throw err; }
  if (!size || size.includes(0)) throw new PictureFileError('damaged');
  const [width, height] = size;
  if (Math.max(width, height) > LIMITS.side || width * height > LIMITS.pixels) throw new PictureFileError('too-large');
  return { kind: found.kind, width, height };
}

// ---------- its pixels ----------
// What the browser does, so that a test can do it instead. decode: a Blob -> a promise for a bitmap, { width, height, close() }, turned the
// way the file says (every browser does that by itself). pixels: a bitmap as { width, height, data }, in that size.
const BROWSER = {
  decode: blob => createImageBitmap(blob),
  pixels(bitmap, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No canvas');
    ctx.imageSmoothingEnabled = width !== bitmap.width || height !== bitmap.height;   // (a sprite needs its own pixels)
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    canvas.width = canvas.height = 0;                          // (gives its memory back at once)
    return { width, height, data };
  },
};

// One after the other: two large ones at once would need twice the memory.
let before = Promise.resolve();
// Returns a promise for { picture: { width, height, data } } or { refused: { code, text } }; it never fails.
export function openPicture(file, browser = BROWSER) {
  const mine = before.then(() => opened(file, browser)).then(picture => ({ picture }), err => {
    const code = err instanceof PictureFileError ? err.code : 'damaged';
    return { refused: { code, text: PROBLEMS[code] } };
  });
  before = mine;
  return mine;
}
async function opened(file, { decode, pixels }) {
  if (file.size > LIMITS.bytes) throw new PictureFileError('too-big');
  const { kind, width, height } = checkPicture(new Uint8Array(await file.slice(0, HEAD).arrayBuffer()), file.size);
  // (Its kind goes along, so that nothing else in it is taken for one.)
  const bitmap = await inTime(decode(file.slice(0, file.size, `image/${kind}`)));
  try {
    const { width: w, height: h } = bitmap;
    if (!(w === width && h === height) && !(w === height && h === width)) throw new PictureFileError('damaged');   // (its first bytes said something else)
    const scale = Math.min(1, AT_ONCE / Math.max(w, h));
    return pixels(bitmap, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  } finally { bitmap.close(); }
}
// A decoder can't be stopped: what comes after the time is up is only closed.
function inTime(bitmap) {
  let late = false, timer;
  const over = new Promise((_, no) => { timer = setTimeout(() => { late = true; no(new PictureFileError('slow')); }, LIMITS.wait); });
  bitmap.then(one => { if (late) one.close(); }, () => {});
  return Promise.race([bitmap, over]).finally(() => clearTimeout(timer));
}
