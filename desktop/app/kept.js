// What the overlay's page keeps to draw with, for the debug log and the long run that reads it (tests/live/long.mjs): whether its
// memory grows because more and more of that is there. The page loads this file only with COMPANIONS_DEBUG=log; without that
// switch nothing is counted and nothing is changed.

// The file that asked for a canvas, from where the browser says the call came from: Chromium writes "at makeSheet (http://…/x.js:3:9)",
// WebKit "makeSheet@tauri://…/x.js:3:9". The first line is this file's own.
export const askedBy = stack => String(stack).match(/[^/\s]+\.js(?=:\d+:\d+)/g)?.find(file => file !== 'kept.js') ?? 'unknown';

// Counts the canvases that `doc` makes from now on, for as long as each of them is there: a canvas that nobody holds any more counts
// until the browser has cleaned it up, as its memory does. `bytes`: four for each pixel. What the browser needs besides isn't in it.
// `by`: the same for each file that made some that are there, those with the most bytes first.
export function countCanvases(doc = document) {
  const make = doc.createElement, all = new Map();             // (all: a canvas, held weakly → who asked for it)
  let made = 0;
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

// How old the oldest thing is that the page has thrown away and the browser still has, in ms: what is thrown away counts as used
// memory until then. Each call throws one small object away, held until the next call: by then the browser takes it for one that
// stays, and only finds it when it goes through all of its memory, which it does seldom. So right after that it is 0.
export function thrownAway(now = () => performance.now()) {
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
