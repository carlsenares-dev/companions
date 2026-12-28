// What the overlay's page keeps to draw with, for the debug log and the long run that reads it (tests/live/long.mjs): whether its
// memory grows because more and more of that is there. The page loads this file only with COMPANIONS_DEBUG=log; without that
// switch nothing is counted and nothing is changed.

// The file that asked for a canvas, from where the browser says the call came from: Chromium writes "at makeSheet (http://…/x.js:3:9)",
// WebKit "makeSheet@tauri://…/x.js:3:9". The first line is this file's own.
export const askedBy = stack => String(stack).match(/[^/\s]+\.js(?=:\d+:\d+)/g)?.find(file => file !== 'kept.js') ?? 'unknown';

// Counts the canvases that are in `doc` (the stage: `page`, for no file asked for it) and those it makes from now on, for as long as
// each of them is there: a canvas that nobody holds any more counts until the browser has cleaned it up, as its memory does. `bytes`:
// four for each pixel. What the browser needs besides isn't in it. `by`: the same for each file that made some that are there, those
// with the most bytes first. Not counted are those that were made before and aren't in `doc`: the few the engine draws one thing at a
// time into (`off` and `spareLimb` in companion.js, `spare` in stage.js), each as large as the last thing it was used for.
export function countCanvases(doc = document) {
  const make = doc.createElement, all = new Map([...doc.querySelectorAll('canvas')].map(el => [new WeakRef(el), 'page']));   // (all: a canvas, held weakly → who asked for it)
  let made = all.size;
  doc.createElement = function (tag, ...more) {
    const el = make.call(this, tag, ...more);
    if (String(tag).toLowerCase() === 'canvas') { made++; all.set(new WeakRef(el), askedBy(new Error().stack)); }
    return el;
  };
  return () => {
    let there = 0, bytes = 0;
    const by = {};
    for (const [ref, file] of all) {
      const canvas = ref.deref(), size = canvas && 4 * canvas.width * canvas.height;
      if (!canvas) { all.delete(ref); continue; }
      const its = by[file] ??= { canvases: 0, bytes: 0 };
      there++; bytes += size; its.canvases++; its.bytes += size;
    }
    return { made, there, bytes, by: Object.fromEntries(Object.entries(by).sort((a, b) => b[1].bytes - a[1].bytes)) };
  };
}

// How long ago the oldest marker was thrown away that the browser hasn't cleaned up yet, in ms. Each call throws one marker away, a
// small object held until the next call: by then the browser takes it for one that stays, and usually finds it only when it goes
// through all of its memory, which it does seldom. 0: it has cleaned up all of the markers. That says nothing about anything else the
// page threw away, nor whether the browser gave memory back.
export function oldestMarker(now = () => performance.now()) {
  const waiting = [];
  let held = {};
  return () => {
    while (waiting.length && !waiting[0].ref.deref()) waiting.shift();
    const oldest = waiting.length ? now() - waiting[0].since : 0;
    waiting.push({ ref: new WeakRef(held), since: now() });
    held = {};
    return oldest;
  };
}
