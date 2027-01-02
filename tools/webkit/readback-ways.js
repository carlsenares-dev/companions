// The ways to read a canvas back, each tried with a canvas of its own that is painted in one color: in a page, and in a worker,
// which loads this file again. For tools/check-readback.mjs.
// What comes of one: { saw } with 'right', 'empty' (nothing in it), a color that isn't the one painted, or what went wrong;
// `more` has an error's words.
const COLOR = [200, 100, 50, 255], MEMORY = { willReadFrequently: true }, SIZES = [1, 64, 512];
const WAITS = [0, 300];      // ms between painting and reading
const LONGEST = 10000;       // for one way, in ms
const isWorker = typeof document === 'undefined';
const pause = ms => new Promise(done => setTimeout(done, ms));

// ---------- canvases ----------
const MAKERS = {
  'a canvas': size => Object.assign(document.createElement('canvas'), { width: size, height: size }),
  'an OffscreenCanvas': size => new OffscreenCanvas(size, size),
};
const KINDS = {
  'plain': (make, size) => painted(make, size),
  'willReadFrequently': (make, size) => painted(make, size, MEMORY),
  'plain, drawn onto one with willReadFrequently': (make, size) => copied(make, size, painted(make, size).canvas),
  'plain, filled by putImageData, drawn onto such a one': (make, size) => copied(make, size, filled(make, size).canvas),
};
function filled(make, size) {
  const ctx = make(size).getContext('2d'), image = ctx.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) image.data.set(COLOR, i);
  ctx.putImageData(image, 0, 0);
  return ctx;
}
function painted(make, size, settings) {
  const ctx = make(size).getContext('2d', settings);
  ctx.fillStyle = `rgb(${COLOR.slice(0, 3)})`;
  ctx.fillRect(0, 0, size, size);
  return ctx;
}
function copied(make, size, picture) {
  const ctx = make(size).getContext('2d', MEMORY);
  ctx.drawImage(picture, 0, 0);
  return ctx;
}

// ---------- ways to read ----------
// (A picture that came out another way is read on a canvas with willReadFrequently. Where that can't be read either, its own line says so.)
function pixels(ctx, size) {
  const { data } = ctx.getImageData(0, 0, size, size);
  if (!data.some(Boolean)) return 'empty';
  for (let i = 0; i < data.length; i += 4) if (COLOR.some((v, k) => Math.abs(v - data[i + k]) > 3)) return `rgba ${[...data.slice(i, i + 4)]}`;
  return 'right';
}
async function file(make, size, blob) {
  if (!blob) return 'null';
  if (!blob.size) return 'an empty file';
  return pixels(copied(make, size, await createImageBitmap(blob)), size);
}
const WAYS = {
  getImageData: (make, size, ctx) => pixels(ctx, size),
  async toDataURL(make, size, { canvas }) {
    if (!canvas.toDataURL) return '-';
    const url = canvas.toDataURL();
    return url.startsWith('data:image/png') ? file(make, size, await (await fetch(url)).blob()) : url.slice(0, 20) || 'an empty text';
  },
  toBlob: async (make, size, { canvas }) => file(make, size, await (canvas.toBlob ? new Promise(done => canvas.toBlob(done)) : canvas.convertToBlob())),
  createImageBitmap: async (make, size, { canvas }) => pixels(copied(make, size, await createImageBitmap(canvas)), size),
};
async function tried(way) {
  let timer;
  try {
    return { saw: await Promise.race([way(), new Promise(done => { timer = setTimeout(done, LONGEST, `no answer in ${LONGEST / 1000} s`); })]) };
  } catch (error) { return { saw: error?.name ?? 'an error', more: String(error?.message ?? error) }; } finally { clearTimeout(timer); }
}

// ---------- the tables ----------
async function readAll(where, makers) {
  const rows = [];
  for (const by of makers) for (const kind of Object.keys(KINDS)) for (const size of SIZES) {
    const row = { where, what: `${by}, ${kind}`, size, ways: {} };
    for (const [name, way] of Object.entries(WAYS)) {
      row.ways[name] = [];
      for (const wait of WAITS) row.ways[name].push(await tried(async () => {
        const ctx = KINDS[kind](MAKERS[by], size);
        if (wait) await pause(wait);
        return way(MAKERS[by], size, ctx);
      }));
    }
    rows.push(row);
  }
  return rows;
}
export const inPage = () => readAll('page', Object.keys(MAKERS));
export const inWorker = () => new Promise(done => {
  const failed = more => done([{ where: 'worker', what: 'an OffscreenCanvas', size: '', ways: { getImageData: [{ saw: 'no worker', more }] } }]);
  const worker = new Worker(import.meta.url, { type: 'module' });
  worker.onmessage = ({ data }) => { worker.terminate(); done(data); };
  worker.onerror = event => failed(event.message || 'it did not start');
  setTimeout(failed, 90000, 'no answer in 90 s');
});
if (isWorker) readAll('worker', ['an OffscreenCanvas']).then(rows => postMessage(rows));

// The process that draws ends (page.swift does that, so only in WebKit): what is left of canvases that were painted before, each
// read in one way all the time, and whether new ones can be read.
export async function ended() {
  const end = window.webkit?.messageHandlers.drawing, make = MAKERS['a canvas'];
  if (!end) return [];
  const fresh = size => {
    const [drawn, again, pictured, read] = [1, 2, 3, 4].map(() => painted(make, size)), memory = painted(make, size, MEMORY), copy = make(size).getContext('2d', MEMORY);
    return {
      'plain, drawn onto the same one with willReadFrequently each time': () => { copy.clearRect(0, 0, size, size); copy.drawImage(drawn.canvas, 0, 0); return pixels(copy, size); },
      'plain, drawn onto a new one each time': () => pixels(copied(make, size, again.canvas), size),
      'plain, by createImageBitmap': () => WAYS.createImageBitmap(make, size, pictured),
      'willReadFrequently': () => pixels(memory, size),
      'plain, by getImageData': () => pixels(read, size),      // (the last: it can wait a quarter of a minute)
    };
  };
  const all = () => [1, 64].flatMap(size => Object.entries(fresh(size)).map(([what, way]) => ({ what, size, way })));
  const before = all(), rows = before.map(({ what, size }) => ({ where: 'page', what, size, ways: {} }));
  const look = async (moment, canvases) => { for (const [i, { way }] of canvases.entries()) rows[i].ways[moment] = [await tried(async () => way())]; };
  await look('before', before);
  await end.postMessage('end'); await pause(300);
  await look('0.3 s after', before); await pause(3000);
  await look('3 s later', before);
  await look('painted after it', all());
  return rows;
}
