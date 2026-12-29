// Small pages of made-up windows for tests of the snow that comes from its flakes, held against the rules of it and never against the code. Two ways in:
//
//   const page = lands({ a: [60, 150, 360, 260] });          the lying snow and the flakes by themselves (engine/weather/field.js, flakes.js); windows as [left, top, right, bottom],
//   page.snow(); page.play(60 * SECOND);                     from the back to the front. An hour of it takes no time, since nobody walks in it
//   page.see({ ... });                                       other windows, from the next step on
//   const whole = await weather({ a: [...] }, { calm: true });   the whole weather, as a runtime has it, without companions
//
// Pictures are real ones here, in single pixels, and can be lost: lose() empties every canvas there is, as when the browser's drawing process ends.
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { edgesOf } from './cut-edges.mjs';

const pictures = [];
const whole = v => Math.round(v);
// What the weather asks of a canvas, and nothing else: whatever is missing throws, until a test brings a page with other ones (otherCanvases).
let others = false;
export function otherCanvases() { others = true; delete globalThis.document; }
const missing = new Proxy({}, { get: (_, what) => (others && typeof what === 'string' ? () => {} : undefined) });
export class Picture {
  constructor() { this.size = [300, 150]; this.boxes = null; this.wipe(); this.pen = this.#pen(); pictures.push(this); }
  wipe() { this.dots = new Map(); if (this.boxes) this.boxes = []; }
  get width() { return this.size[0]; } set width(v) { this.size[0] = v; this.wipe(); }
  get height() { return this.size[1]; } set height(v) { this.size[1] = v; this.wipe(); }
  getContext() { return this.pen; }
  addEventListener() {}
  dot(x, y, color) { if (x >= 0 && y >= 0 && x < this.size[0] && y < this.size[1]) this.dots.set(y * 10000 + x, color); }
  #pen() {
    const on = this, kept = [];
    const numbers = (what, all) => { for (const v of all) if (!Number.isFinite(v)) throw new Error(`${what}(${all.join()})`); };
    return {
      __proto__: missing,
      canvas: on, fillStyle: '#000000', globalAlpha: 1, imageSmoothingEnabled: true, globalCompositeOperation: 'source-over',
      save() { kept.push([this.fillStyle, this.globalAlpha]); }, restore() { [this.fillStyle, this.globalAlpha] = kept.pop(); },
      clearRect(x, y, w, h) { numbers('clearRect', [x, y, w, h]); if (x <= 0 && y <= 0 && x + w >= on.width && y + h >= on.height) on.wipe(); else for (const key of on.dots.keys()) { const px = key % 10000, py = (key - px) / 10000; if (px >= x && px < x + w && py >= y && py < y + h) on.dots.delete(key); } },
      fillRect(x, y, w, h) {
        numbers('fillRect', [x, y, w, h]);
        if (on.boxes) { on.boxes.push([x, y, w, h]); return; }
        const color = `${this.fillStyle} ${this.globalAlpha}`;
        for (let py = whole(y); py < whole(y + h); py++) for (let px = whole(x); px < whole(x + w); px++) on.dot(px, py, color);
      },
      drawImage(from, ...at) {
        numbers('drawImage', at);
        if (on.boxes || !from.dots) return;
        const [sx, sy, sw, sh, x, y, w, h] = at.length === 8 ? at : [0, 0, from.width, from.height, at[0], at[1], at[2] ?? from.width, at[3] ?? from.height];
        for (let py = whole(y); py < whole(y + h); py++) for (let px = whole(x); px < whole(x + w); px++) {
          const color = from.dots.get(Math.floor(sy + (py + 0.5 - y) * sh / h) * 10000 + Math.floor(sx + (px + 0.5 - x) * sw / w));
          if (color) on.dot(px, py, color);
        }
      },
      // Pixel by pixel; the color of one is a number then, with how clear it is in its highest part.
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData({ width, data }, x, y, l, t, w, h) {
        const all = new Uint32Array(data.buffer);
        for (let row = t; row < t + h; row++) for (let col = l; col < l + w; col++) { const color = all[row * width + col]; if (color) on.dot(x + col, y + row, color); else on.dots.delete((y + row) * 10000 + x + col); }
      },
      // (What is laid over somebody's feet is cut out along a line: here all of its box counts.)
      beginPath() {}, moveTo(...at) { numbers('moveTo', at); }, lineTo(...at) { numbers('lineTo', at); }, closePath() {}, clip() {},
      getImageData(x, y) { return { width: 1, height: 1, data: [0, 0, 0, on.dots.has(y * 10000 + x) ? 255 : 0] }; },
    };
  }
}
export function lose() { for (const picture of pictures) picture.wipe(); }
globalThis.document ??= { createElement: () => new Picture() };
globalThis.window ??= { devicePixelRatio: 1 };

const { env } = await import('../../engine/core.js');
const world = await import('../../engine/world.js');
const { hooks } = await import('../../engine/hooks.js');
const { useClock } = await import('../../engine/clock.js');
export const field = await import('../../engine/weather/field.js');
export const falling = await import('../../engine/weather/flakes.js');
export const showers = await import('../../engine/weather/showers.js');
export const heaps = await import('../../engine/weather/heaps.js');
export const { SNOW_WEATHER: SNOW } = await import('../../engine/weather/snow.js');
const { createWeather } = await import('../../engine/weather/index.js');
export { env, hooks, world };

export const SECOND = 1000, MINUTE = 60 * SECOND, NOON = Date.UTC(2026, 11, 22, 12), S = 3, W = 600, H = 400;
export const ASKED = 'only when asked for';                  // (no word for how often: no shower of its own)
const INSET = 4;                                             // (so much of a window's top edge is round at either end: nothing stands there)

// Again for each seed, and what goes wrong says for which.
export function forSeeds(what, seeds, test) {
  for (let seed = 1; seed <= seeds; seed++) {
    try { test(randomFrom(seedOf(`${what} ${seed}`)), seed); } catch (e) { const said = `seed ${seed}: ${e.message}`; e.stack = `${said}\n${e.stack}`; e.message = said; throw e; }
  }
}
export const between = (random, lo, hi) => lo + random() * (hi - lo), oneOf = (random, list) => list[Math.floor(random() * list.length)];
// When a snowfall begins, another one for every seed: the clock is all that the snow has to go by.
export const beginning = seed => NOON + seed * 7919 * SECOND + seed * 137;
export function someWindow(random, { w = W, h = H } = {}) {
  const l = Math.round(between(random, -60, w - 60)), t = Math.round(between(random, 5, h - 60));
  return [l, t, l + Math.round(between(random, 30, w * 0.7)), t + Math.round(between(random, 20, h * 0.6))];
}
export const someWindows = (random, n, size) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, someWindow(random, size)]));

let here = { windows: {}, w: W, h: H, floor: {} };
const boxes = windows => Object.entries(windows).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l, t, r, b }));
function snapshot() {
  const { windows, w, h, floor, notch, cut } = here, all = boxes(windows);
  // (Beside a camera notch an edge comes in pieces, as the desktop hands it in.)
  const parts = ({ l, r, t }) => (!notch || t <= notch[1] || l >= notch[0] || r <= notch[2] ? [[l + INSET, r - INSET]] : [[l + INSET, notch[0]], [notch[0], notch[2], t - notch[1]], [notch[2], r - INSET]]);
  const page = { viewport: { width: w, height: h }, ceiling: 0, floor: { x1: 0, x2: w, y: h - 20, ...floor }, occluders: all };
  if (cut) return { ...page, surfaces: all.flatMap(one => edgesOf(one, { W: w, notch })) };
  return { ...page, surfaces: all.flatMap(one => parts(one).map(([x1, x2, room], i) => ({ id: `${one.id}:${i ? `${i}:` : ''}top`, ownerId: one.id, kind: 'edge', x1, x2, y: one.t, ...(room !== undefined && { room }) }))) };
}
world.initWorld({ snapshot });
function use(page) {
  here = page;
  Object.assign(env, { ctx: page.canvas.getContext(), S: page.S, W: page.w, H: page.h });
  world.refreshWorld();
}
const canvas = (w, h, listens) => { const made = new Picture(); made.width = w; made.height = h; if (listens) made.boxes = []; return made; };

// kind: other numbers than snow.js has; at: the time of day it begins with; floor: more of what the host says of it; notch: [left, bottom, right] of a camera's;
// cut: an edge ends at the sides of the page, and says how far it goes on, as the desktop tells it; listens: what is drawn on the page is only written down
// (page.canvas.boxes: [x, y, width, height]).
export function lands(windows = {}, { w = W, h = H, kind = SNOW, at = NOON, bottom = false, floor = {}, notch = null, cut = false, size = S, listens = false } = {}) {
  const page = {
    windows, w, h, floor, notch, cut, S: size, canvas: canvas(w, h, listens), now: 1000, wall: at, often: ASKED, started: 0, flakes: null, fell: [], owed: 0, blows: 0,
    see(next) { page.windows = next; },
    snow(started = page.wall, often = ASKED) { page.often = often; page.started = started; return page; },
    // Flakes, too, all over the page at once unless `whole` is false. `of`: other numbers for them.
    flurry({ of = kind, wind = 0, whole = true, seed = 1 } = {}) { page.flakes = falling.createFlakes(of, size, w, h); falling.startFlakes(page.flakes, wind, whole, page.field, seed); return page; },
    use: () => use(page),
    sync(gap = false) { use(page); const fell = field.sync(page.field, world, page.now, gap).map(one => ({ ...one })); page.fell.push(...fell); return fell; },
    advance(wall = page.wall) { field.advance(page.field, wall, page.often, page.started); },
    // One frame, in the order a runtime has them: the windows, the clock (as often as the snow asks for it), the flakes.
    step(ms = 100) {
      page.now += ms; page.wall += ms; page.owed += ms;
      const fell = page.sync();
      if (page.owed >= kind.steps.falling) { page.owed = 0; page.advance(); }
      if (page.flakes) falling.stepFlakes(page.flakes, page.field, world.windowList(), Math.min(ms, kind.steps.longest), page.now, 0, page.blows);
      return fell;
    },
    play(ms, each = 100, then = null) { for (let left = ms; left > 0; left -= each) { page.step(Math.min(each, left)); then?.(page); } page.advance(); return page; },
    heap: id => page.field.heaps.get(id),
    on: id => { const heap = page.heap(id); return heap ? [...heap.h.slice(0, heap.n)] : []; },
    sum: (id = null) => { let all = 0; for (const heap of page.field.heaps.values()) if (id === null || heap.owner === id) for (let c = 0; c < heap.n; c++) all += heap.h[c]; return all; },
    // What windows that came back just now had no room for yet: it is set aside for a moment.
    aside() { let all = 0; for (const { whole, first, n } of page.field.heaps.values()) whole?.h.forEach((v, c) => { if (whole.first + c < first || whole.first + c >= first + n) all += v; }); return all; },
    all: () => Object.fromEntries([...page.field.heaps.values()].map(heap => [heap.owner, page.on(heap.owner)])),
    draw() { use(page); page.canvas.wipe(); heaps.drawHeaps(page.field, page.now, page.wall); return page.canvas; },
  };
  use(page);
  page.field = field.createField(kind, size, w, h, at);
  page.sync();
  if (bottom) { field.setBottom(page.field, true); page.sync(); }
  return page;
}

// The whole weather. calm: the computer is set to less motion; saves: it saves power (so no flakes are made). ms: how long each frame is.
export async function weather(windows = {}, { w = W, h = H, at = NOON, calm = false, saves = false, bottom = false, floor = {} } = {}) {
  const had = globalThis.matchMedia, errors = [];
  globalThis.matchMedia = () => ({ matches: calm, addEventListener() {}, removeEventListener() {} });
  const page = {
    windows, w, h, floor, S, canvas: canvas(w, h, true), now: 1000, wall: at, errors,
    see(next) { page.windows = next; },
    set: (more = {}) => page.weather.set({ kind: 'snow', often: ASKED, started: page.wall, balls: false, bottom, ...more }),
    frame(ms = 100, wall = ms) {
      page.now += ms; page.wall += wall;
      uses();
      page.canvas.wipe();
      page.weather.step(page.now);
      page.weather.drawBehind(page.now); page.weather.drawFeet(page.now); page.weather.drawFront(page.now);
      if (errors.length) throw errors[0];
    },
    play(ms, each = 100) { for (let left = ms; left > 0; left -= each) page.frame(Math.min(each, left)); return page; },
    // How high it lies in every column of the page, along that window's top or the floor.
    depths(id) { uses(); const ledge = world.discoverLedges().find(one => one.id === (id === 'floor' ? id : `${id}:top`)); return ledge ? Array.from({ length: Math.floor(w / S) }, (_, c) => hooks.weather.depthAt(ledge, (c + 0.5) * S)) : []; },
    sum: id => page.depths(id).reduce((all, v) => all + v, 0),
    close() { page.weather.destroy(); useClock(null); if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; },
  };
  // (Pretend time here, too: no flakes are made when frames take long, and how busy this computer is has nothing to do with it. And several pages can go on beside each other.)
  let mine = null;
  const uses = () => { use(page); useClock({ now: () => page.now, frame() {}, later() {} }); if (mine) hooks.weather = mine; };
  uses();
  page.weather = createWeather({ cast: () => [], idle: () => 0, resting: () => Infinity, saving: () => saves, wallNow: () => page.wall, hintDue: () => false, hintDone() {}, report: e => errors.push(e) });
  mine = hooks.weather;
  return page;
}
