// What is on a canvas of the page, for the checks that run in it. Everywhere the same way: through a copy in the computer's memory,
// since in the WebKit of macOS 27 (seen on GitHub's machines) a plain canvas can't be read (engine/readback.js,
// tools/check-readback.mjs). The copy is a new one each time: one that was there when the process that draws ended stays empty.
//   const { readPixels, readPicture } = await import('/tools/webkit/read-canvas.js');
//   readPixels(canvas, x, y, w, h)   what getImageData gives for that part of it, or for all of it
//   readPicture(canvas)              what toDataURL gives: the same text for the same picture
// A check that counts how often the menu reads a canvas imports this before it counts: these readings aren't the menu's.
const { getContext, toDataURL } = HTMLCanvasElement.prototype, { getImageData } = CanvasRenderingContext2D.prototype;

function copied(canvas, x, y, w, h) {
  const copy = document.createElement('canvas'), ctx = getContext.call(copy, '2d', { willReadFrequently: true });
  copy.width = w; copy.height = h;
  if (canvas.width && canvas.height) ctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);   // (one without a size has nothing on it)
  return ctx;
}
export function readPixels(canvas, x = 0, y = 0, w = canvas.width, h = canvas.height) {
  // (Whole pixels, as getImageData takes them: half of one would be mixed with the next.)
  const [left, top] = [x, y].map(Math.trunc);
  return getImageData.call(copied(canvas, left, top, w, h), 0, 0, w, h);
}
export function readPicture(canvas) {
  const { width, height } = canvas;
  if (!width || !height) return 'data:,';                     // (what toDataURL gives for one without a size)
  const picture = toDataURL.call(copied(canvas, 0, 0, width, height).canvas);
  if (!picture.startsWith('data:image/png')) throw new Error(`a canvas of ${width} x ${height} gives no picture: ${picture.slice(0, 20)}`);
  return picture;
}
