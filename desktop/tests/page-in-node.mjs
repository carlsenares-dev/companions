// An overlay's page (app/overlay.js) as it is, with the real runtime, in Node: no browser, a canvas that only remembers what was painted,
// and a clock that is moved on by hand. The app is the test's: `answers(command, args)` is what comes back for each thing the page asks
// it, and `tell(event)` is what it says by itself. Import this before anything of the engine.
//   const page = await openPage({ companions: ['bit'], answers });
//   await page.goes(3000);
import './as-staged.mjs';
import { readFileSync } from 'node:fs';
import { setImmediate as turn } from 'node:timers/promises';
import { PaintedCanvas, design } from '../../tools/live-runtime.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const SIZE = { width: 1200, height: 800 }, BEGAN = Date.UTC(2031, 5, 5, 12);
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval, performance: globalThis.performance, now: Date.now, random: Math.random };

// ---------- the clock ----------
let time = 1000, last = 0;
const timers = new Map(), frames = new Map();
const later = (every, cb, ms = 0, args) => { timers.set(++last, { at: time + Math.max(0, ms), every: every ? Math.max(1, ms) : 0, cb: () => cb(...args) }); return last; };
function takeClock() {
  Object.assign(globalThis, {
    setTimeout: (cb, ms, ...args) => later(false, cb, ms, args), setInterval: (cb, ms, ...args) => later(true, cb, ms, args),
    clearTimeout: id => timers.delete(id), clearInterval: id => timers.delete(id),
    requestAnimationFrame: cb => { frames.set(++last, cb); return last; }, cancelAnimationFrame: id => frames.delete(id),
  });
  Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: { now: () => time } });
  Date.now = () => BEGAN + time;
}
function giveClockBack() {
  const { performance, now, random, ...timed } = real;
  Object.assign(globalThis, timed);
  Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: performance });
  Date.now = now; Math.random = random;
  timers.clear(); frames.clear(); files.clear();
}
// So much time goes by, in steps as long as a display's frame, and everything that falls due runs.
async function goes(ms, each = 1000 / 60) {
  for (const end = time + ms; time < end - 1e-6;) {
    time = Math.min(end, time + each);
    for (const [id, timer] of [...timers].sort(([, a], [, b]) => a.at - b.at)) {
      if (timer.at > time || !timers.has(id)) continue;
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.cb();
    }
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(time);
    await turn();
  }
}
// Files are read in real time: until then the clock stands still.
async function until(done, what = 'that') {
  for (const end = real.now() + 20000; !done(); await turn()) if (real.now() > end) throw new Error(`waited for ${what} in vain`);
}

// ---------- the page ----------
const files = new Map();                     // id -> what its design waits for (`slow`)
const catalog = ids => ids.map(id => ({ id, name: design(id).name, group: 'Others' }));
let pages = 0;

// `known`: all the companions there are for the page. The rest of `config` is what the app says when the page asks for it at the start.
export async function openPage({ companions = [], known = ['bit', 'duck', 'bee', 'snail'], answers = () => null, seed = 'page', ...config } = {}) {
  const page = ++pages, asked = [], errors = [], right = [], consoleError = console.error;
  takeClock();
  Math.random = randomFrom(seedOf(seed));
  console.error = e => { errors.push(e); };
  const canvas = Object.assign(new PaintedCanvas(), { ownerDocument: globalThis.document, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, ...SIZE }), hasPointerCapture: () => false });
  Object.assign(globalThis.document, { getElementById: () => canvas, querySelectorAll: () => [canvas], addEventListener() {}, documentElement: {} });
  Object.assign(globalThis, { addEventListener() {}, innerWidth: SIZE.width, innerHeight: SIZE.height });
  globalThis.fetch = async url => {
    const { href } = new URL(url), id = href.match(/companions\/([^/]+)\/design\.json$/)?.[1];
    if (href.endsWith('/catalog.json')) return { ok: true, json: async () => catalog(known) };
    await files.get(id);
    return { ok: true, json: async () => JSON.parse(readFileSync(new URL(href))) };
  };
  globalThis.__TAURI__ = { core: {
    Channel: class { onmessage = null; },
    invoke: async (command, args) => {
      if (command === 'attach') {
        return { label: 'overlay-0', page, stretch: 0, companions, inhabited: true, ...SIZE, pixelScale: 1, unit: 1, halvesCanvas: true,
          world: { viewport: { ...SIZE, dpr: 1 }, floor: { x1: 0, x2: SIZE.width, y: SIZE.height - 40, z: 9, weight: 0.4 }, surfaces: [], occluders: [] },
          made: { rev: 0, files: [] }, clickOpensByDefault: [], store: {}, power: 'mains', paused: false, primary: true, hint: null, notice: null, offer: null, ...config,
          debug: { log: true, freeze: false, measure: false, fps: null } };
      }
      if (command === 'debug_log') {
        const { entry } = args;
        if (entry.kind === 'set_right') right.push([entry.what, entry.about]); else if (entry.kind === 'error') errors.push(entry);
        return null;
      }
      asked.push({ command, args });
      return answers(command, args);
    },
  } };
  delete globalThis.__companions;
  await import(`../app/overlay.js?${page}`);
  const { runtime } = globalThis.__companions;
  return {
    number: page, runtime, canvas, asked, errors, goes, until,
    now: () => time,
    tell: event => globalThis.fromApp(event),
    // Who is on screen here.
    cast: () => [...runtime.getOptions().companions].sort(),
    said: command => asked.filter(a => a.command === command).map(a => a.args),
    // What the page set right by itself, as [what, about].
    setRight: () => [...right],
    hidden: () => canvas.style.visibility === 'hidden',
    // The design of that one takes until the function that comes back is called (with an error: it can't be had).
    slow(id) { let done; files.set(id, new Promise((ok, no) => { done = error => { files.delete(id); if (error) no(error); else ok(); }; })); files.get(id).catch(() => {}); return done; },
    async close() {
      let over = false;
      const gone = runtime.destroy().then(() => { over = true; });
      while (!over) await goes(100);
      await gone;
      giveClockBack();
      console.error = consoleError;
    },
  };
}
