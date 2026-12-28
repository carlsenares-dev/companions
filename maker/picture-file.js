// From the file of a picture somebody dropped or picked to its pixels, for picture.js.
//
//   const { picture, refused } = await openPicture(file);     // file: a File or a Blob
//   if (refused) ...                                          // { code, text }: one of PROBLEMS
//
// What kind of picture it is and how large is read from its bytes here, before anything decodes it: a small file can
// say it's 60,000 pixels wide, and a decoder makes room for all of them. Then the browser decodes it. Nothing leaves the page.
import { pngSize } from './skin/file.js';
import { isPng } from './skin/png.js';

const MB = 1024 * 1024;
export const LIMITS = { bytes: 20 * MB, pixels: 24e6, side: 10000, wait: 10000 };   // 24 million pixels are 96 MB decoded; wait in milliseconds
export const AT_ONCE = 2048;                                   // pixels a side a picture is read with: a larger one is made smaller first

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

// ---------- what its bytes say ----------
const startsWith = (bytes, at, text) => [...text].every((ch, i) => bytes[at + i] === ch.charCodeAt(0));
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const viewOf = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
// (A DataView throws past its end: a file that ends too early.)
const KINDS = [
  { kind: 'png', is: isPng, size: pngSize },
  { kind: 'jpeg', is: bytes => startsWith(bytes, 0, '\u00ff\u00d8\u00ff'), size: jpegSize },
  { kind: 'gif', is: bytes => startsWith(bytes, 0, 'GIF87a') || startsWith(bytes, 0, 'GIF89a'), size: gifSize },
  { kind: 'webp', is: bytes => startsWith(bytes, 0, 'RIFF') && startsWith(bytes, 8, 'WEBP'), size: webpSize },
];
// A JPEG is a row of parts, each with a mark and its length, and pixels behind some of them. One part is its frame's header (C0
// to CF, but for three that are something else), with its size. Where a file is odd, decoders go on in ways of their own: one takes
// the first of two headers, another the last, and so another size than the one found here. So all of it is looked at: before its
// pixels only parts that are known, and one header in all of it. And a decoder gets no more than that: it goes up to its end, so
// that nothing behind it can be taken for a part. Gives [width, height, where it ends], without the last when it's cut off.
const FRAMES = range(0xc0, 0xcf).filter(mark => ![0xc4, 0xc8, 0xcc].includes(mark)), PIXELS = 0xda, END = 0xd9;
const PARTS = [...FRAMES, 0xc4, 0xcc, PIXELS, 0xdb, 0xdd, 0xfe, ...range(0xe0, 0xef)];
const NEW_HEIGHT = 0xdc;                                       // a part behind the pixels that says how high it is after all
function jpegSize(view, bytes) {
  let size = null, pixels = false;                             // pixels: some were there already
  for (let at = 2; ;) {
    if (pixels) at = afterPixels(bytes, at);
    if (at < 0 || (pixels && at + 4 > bytes.length && bytes[at + 1] !== END)) return size;   // (cut off there: what came before can be shown)
    const mark = view.getUint8(at + 1);
    if (view.getUint8(at) !== 0xff || mark === NEW_HEIGHT) return null;
    if (mark === 0xff) { at++; continue; }                     // (any number of these may stand before one)
    if (mark === END) return pixels ? [...size, at + 2] : null;   // (what comes then is another file)
    if (!PARTS.includes(mark)) { if (!pixels) return null; at += 2; continue; }   // (in its pixels it's only damage)
    if (FRAMES.includes(mark)) {
      if (size) return null;
      size = [view.getUint16(at + 7), view.getUint16(at + 5)];
    }
    if (mark === PIXELS) { if (!size) return null; pixels = true; }
    const length = view.getUint16(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
}
// Where the next mark is behind pixels, or -1. In them FF comes with 00 or with D0 to D7, which are no parts.
function afterPixels(bytes, from) {
  for (let at = bytes.indexOf(0xff, from); at >= 0; at = bytes.indexOf(0xff, at + 2)) {
    const next = bytes[at + 1];
    if (next !== 0 && !(next >= 0xd0 && next <= 0xd7)) return at;
  }
  return -1;
}
// The size of its screen, if its first picture fits in there: a decoder makes room for that one, too. Before it come a table of
// colors and extensions, each of these in parts with their length, up to one with none.
function gifSize(view) {
  const [width, height] = [6, 8].map(at => view.getUint16(at, true)), table = view.getUint8(10);
  let at = 13 + (table & 0x80 ? 3 * 2 ** ((table & 7) + 1) : 0);
  while (view.getUint8(at) === 0x21) {
    for (at += 2; view.getUint8(at); ) at += 1 + view.getUint8(at);
    at++;
  }
  if (view.getUint8(at) !== 0x2c) return null;
  const [left, top, w, h] = [1, 3, 5, 7].map(n => view.getUint16(at + n, true));
  return left + w <= width && top + h <= height ? [width, height] : null;
}
function webpSize(view, bytes) {
  const three = at => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  if (startsWith(bytes, 12, 'VP8X')) return [three(24) + 1, three(27) + 1];
  if (startsWith(bytes, 12, 'VP8L')) { if (view.getUint8(20) !== 0x2f) return null; const bits = view.getUint32(21, true); return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]; }
  if (startsWith(bytes, 12, 'VP8 ')) return startsWith(bytes, 23, '\u009d\u0001\u002a') ? [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff] : null;
  return null;
}

// bytes: the file, a Uint8Array. Its first 1 MB is enough to see what kind it is, and the size of a PNG; length: how long all of it
// is then. Returns { kind, width, height } as the file says them (a photo can be lying on its side), or throws a PictureFileError.
export function checkPicture(bytes, length = bytes.length) { const { kind, width, height } = checked(bytes, length); return { kind, width, height }; }
// end: how much of it a decoder is to get.
function checked(bytes, length) {
  if (length > LIMITS.bytes) throw new PictureFileError('too-big');
  const found = KINDS.find(({ is }) => is(bytes));
  if (!found) throw new PictureFileError('not-picture');
  let size = null;
  try { size = found.size(viewOf(bytes), bytes); } catch (err) { if (!(err instanceof RangeError)) throw err; }
  if (!size || size.includes(0)) throw new PictureFileError('damaged');
  const [width, height, end = length] = size;
  if (Math.max(width, height) > LIMITS.side || width * height > LIMITS.pixels) throw new PictureFileError('too-large');
  return { kind: found.kind, width, height, end };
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
const GIVE_UP = 60000;                                        // ms from the start of a decode that may never answer
let before = Promise.resolve(), decoding = null;
// Returns a promise for { picture: { width, height, data } } or { refused: { code, text } }; it never fails.
export function openPicture(file, browser = BROWSER) {
  const mine = before.then(() => opened(file, browser)).then(picture => ({ picture }), err => {
    const code = err instanceof PictureFileError ? err.code : 'damaged';
    return { refused: { code, text: PROBLEMS[code] } };
  });
  before = mine.then(() => {});
  return mine;
}
async function opened(file, { decode, pixels }) {
  // After the first timeout the decoder still has the place for the rest of the minute.
  if (decoding) throw new PictureFileError('slow');
  if (file.size > LIMITS.bytes) throw new PictureFileError('too-big');
  const { kind, width, height, end } = checked(new Uint8Array(await inTime(file.arrayBuffer())), file.size);
  // (Its kind goes along, so that nothing else in it is taken for one.)
  const job = decoding = Promise.resolve(decode(file.slice(0, end, `image/${kind}`)));
  const timer = setTimeout(() => { decoding = null; }, GIVE_UP);
  const bitmap = await inTime(job.finally(() => {
    if (decoding === job) { clearTimeout(timer); decoding = null; }
  }));
  try {
    const { width: w, height: h } = bitmap;
    if (!(w === width && h === height) && !(w === height && h === width)) throw new PictureFileError('damaged');   // (it said something else)
    const scale = Math.min(1, AT_ONCE / Math.max(w, h));
    return pixels(bitmap, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  } finally { bitmap.close(); }
}
// Reading and decoding can't be stopped: a bitmap that comes after the time is up is only closed.
function inTime(job) {
  let late = false, timer;
  const over = new Promise((_, no) => { timer = setTimeout(() => { late = true; no(new PictureFileError('slow')); }, LIMITS.wait); });
  job.then(one => { if (late) one.close?.(); }, () => {});
  return Promise.race([job, over]).finally(() => clearTimeout(timer));
}
