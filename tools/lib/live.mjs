// The real runtime in Node, on a pretend clock and a made-up screen: for tests of what companions do,
// alone and together, when they're picked up, taken away or their window closes. Nothing is painted:
// the canvas only takes the calls (and refuses a color no browser would take).
//
//   const world = await live(['cat', 'bit'], { surfaces: [...] });
//   const show = world.runtime.showMe.run('cat', 'headbunt');
//   await world.until(() => world.me('bit').rot);          // plays on until then (or fails)
//   const drop = world.pickUp('bit');
//   ...
//   await world.close();                                   // always: only one runtime may exist
//
// A surface is what a host reports (runtime/README.md): { id, kind: 'edge', x1, x2, y }. Change
// `world.screen` while it runs to close a window or resize the screen. What goes wrong inside a run
// (the runtime logs it and lives on) is collected in `world.errors`. So is any change to what somebody was
// drawn with (`me.rig`): it is kept for the next frame, so here it's frozen.
// With MODES_IN_FORCE=1 before the command a person could change the modes (engine/saved-modes.js) and hasn't: any test once more with that.
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const FRAME = 16;                          // ms
// Whatever can't be changed any more, down to every square, once.
function freeze(what) {
  if (typeof what !== 'object' || what === null || Object.isFrozen(what)) return;
  Object.freeze(what);
  for (const key in what) freeze(what[key]);
}
const COLOR = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgb|hsl)a?\([\d\s.,%/-]+\)|[a-z]+)$/i;

// A canvas that paints nothing. Whatever it's told to paint with has to be a color.
class Context {
  constructor(canvas) { this.canvas = canvas; this.fillColor = this.lineColor = '#000000'; this.globalAlpha = 1; }
  static check(color) {
    if (typeof color === 'object' ? !color?.addColorStop : !COLOR.test(color)) throw new Error(`Not a color: ${color}`);
    return color;
  }
  set fillStyle(color) { this.fillColor = Context.check(color); }
  get fillStyle() { return this.fillColor; }
  set strokeStyle(color) { this.lineColor = Context.check(color); }
  get strokeStyle() { return this.lineColor; }
  createLinearGradient() { return { addColorStop: (at, color) => { Context.check(color); } }; }
  createRadialGradient() { return this.createLinearGradient(); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return this.getImageData(0, 0, w, h); }
  measureText(text) { return { width: text.length * 6 }; }
}
for (const name of ['save', 'restore', 'setTransform', 'resetTransform', 'transform', 'translate', 'scale', 'rotate', 'clearRect', 'fillRect',
  'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'rect', 'arc', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'fill', 'stroke',
  'clip', 'putImageData', 'fillText', 'setLineDash']) Context.prototype[name] = () => {};
// (As in a browser: with nothing in it, it isn't drawn but throws.)
Context.prototype.drawImage = image => { if (!(image?.width > 0 && image.height > 0)) throw new Error('Drew an empty picture'); };
class Canvas {
  constructor() { this.width = this.height = 300; this.style = {}; this.context = new Context(this); }
  getContext() { return this.context; }
}
globalThis.document ??= { createElement: tag => { if (tag !== 'canvas') throw new Error(`Unexpected DOM access: ${tag}`); return new Canvas(); } };
globalThis.window ??= { devicePixelRatio: 1 };

const { createRuntime } = await import('../../runtime/index.js');
const { duelOn } = await import('../../engine/duel.js');
const { registerDesigns } = await import('../../engine/abilities.js');
const { discoverLedges } = await import('../../engine/world.js');
const { arrive } = await import('../../engine/travel.js');
const { snapShape } = await import('../../engine/companion.js');

const companions = new URL('../../companions/', import.meta.url);
export const ids = JSON.parse(readFileSync(new URL('index.json', companions), 'utf8'));
export const designs = Object.fromEntries(ids.map(id => [id, JSON.parse(readFileSync(new URL(`${id}/design.json`, companions), 'utf8'))]));
registerDesigns(designs);                  // (an ability that draws another companion can't fetch it here)

// One window's top edge in the middle of the screen, over the floor.
export const WINDOW = { id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 500 };

// These companions on a screen, not living a life of their own (alive: false) unless asked to. `host`: an input or parts of a
// world in the place of these here. `weather`: what a host brings for it. `storage`: its storage ({ get, set }), else none.
// `layered`: its windows lie over each other, and over whoever is on them (engine/cover.js). `canvas`: another one, that keeps what is painted (PaintedCanvas in ../live-runtime.mjs).
// `host.bind(runtime)`: what a host does with it before it starts.
// `start`: what the clock begins with (later than the last world's end, where a move keeps the time of the whole page's last one).
export async function live(companionsHere, { surfaces = [WINDOW], occluders = [], floor = {}, home = null, width = 1600, height = 900, size = 4, alive = false, seed = 'live', weather = null, storage = null, start = 100000, options = {}, host = {}, layered = false, canvas = new Canvas(), restingPointer = false } = {}) {
  const real = { random: Math.random, error: console.error, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  const errors = [], failed = e => { errors.push(e); }, reported = new WeakSet();
  let now = start, frames = new Map(), timers = new Map(), serial = 0, send = () => {};
  Math.random = randomFrom(seedOf(String(seed)));
  console.error = (...what) => { errors.push(what.find(w => w instanceof Error) || new Error(what.join(' '))); };
  process.on('unhandledRejection', failed);
  // The runtime waits a moment for a run that's stuck, on the browser's own timer: that's pretend too.
  globalThis.setTimeout = (fn, ms = 0, ...args) => { timers.set(++serial, { at: now + ms, fn: () => fn(...args) }); return serial; };
  globalThis.clearTimeout = id => { timers.delete(id); };

  const screen = { surfaces: surfaces.map(s => ({ ...s })), occluders, floor, home, width, height, layered };
  let runtime = null;
  const world = {
    errors, screen,
    get now() { return now; },
    // The next `ms` of its life, a frame at a time, each so long after the one before.
    async play(ms, every = FRAME) { for (const end = now + ms; now < end;) await frame(every); },
    // One frame, and time that goes by without one.
    frame: (ms = FRAME) => frame(ms),
    pass(ms) { now += ms; },
    // Until cond() holds; how long that took (ms). Fails after `most` ms.
    async until(cond, most = 120000) {
      const from = now;
      while (!cond()) {
        if (now - from > most) throw new Error(`Still waiting after ${most} ms: ${cond}`);
        await frame();
      }
      return now - from;
    },
    me: id => runtime.inspect.all[id],
    // What the person does, as a host tells it: { type: 'activity' }, say.
    send: event => send(event),
    // Puts one down on a surface ('floor' or its id) at screen x, at rest.
    place(id, surface, x) {
      const me = world.me(id), ledge = discoverLedges().find(l => l.id === surface), q = ledge.geom();
      arrive(me, { ledge, dx: x - q.x1, rest: 'stand' });
      snapShape(me);
    },
    // The person picks one up in the middle of what shows of it (one dug in shows above the ground only). What comes
    // back lets it go again.
    pickUp(id) {
      const me = world.me(id), { l, r, t } = me.bbox, b = me.sink > 0 ? Math.min(me.bbox.b, me.y) : me.bbox.b;
      const at = { x: (l + r) / 2, y: (t + b) / 2 };
      if (!send({ type: 'down', pointerId: 1, ...at })) throw new Error(`Nobody to pick up where ${id} is`);
      send({ type: 'move', pointerId: 1, x: at.x + 20, y: at.y - 60 });
      return () => { send({ type: 'up', pointerId: 1 }); };
    },
    // The person does something somewhere: nobody naps for a while.
    touch() { send({ type: 'activity' }); },
    async close() {
      const gone = runtime?.destroy();
      let done = !gone;
      gone?.then(() => { done = true; });
      for (let k = 0; !done && k < 100; k++) await frame();
      process.off('unhandledRejection', failed);
      Math.random = real.random; console.error = real.error;
      globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout;
    },
  };
  let reads = 0, stuck, nextMove = start + 1000, visit = 0;
  function readClock() {
    if (++reads > 150000) {
      reads = 0;
      stuck = new Error('Over 150000 clock reads in one frame at ' + now + ' ms');
      throw stuck;
    }
    return now;
  }
  async function frame(ms = FRAME) {
    reads = 0;
    stuck = null;
    now += ms;
    // Alternate eight seconds beside a companion with eight away.
    if (restingPointer && now >= nextMove) {
      const { cast } = runtime.inspect;
      const box = visit % 2 ? null : cast[visit / 2 % cast.length]?.bbox;
      send(box ? { type: 'move', pointerId: 1, pointerType: 'mouse', x: box.r + 24, y: box.t + 4 } : { type: 'out' });
      nextMove += 8000;
      visit++;
    }
    for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { timers.delete(id); t.fn(); }
    const due = frames; frames = new Map();
    const before = duelOn();
    for (const fn of due.values()) fn(now);
    // A duel can end during this very frame. Collect its first fault
    // with the other errors even if it is no longer the current one.
    for (const D of [before, duelOn()]) if (D?.apartError !== undefined && !reported.has(D)) {
      reported.add(D);
      failed(D.apartError);
    }
    for (const me of runtime?.inspect.cast ?? []) { freeze(me.rig); for (const { c } of me.babies) freeze(c.rig); }
    await setImmediate();                  // everything that was waiting for this frame has its turn
    if (stuck) throw stuck;
  }
  try {
    runtime = await createRuntime({
      canvas, fights: host.fights, together: host.together, designs: Object.fromEntries(companionsHere.map(id => [id, designs[id]])),
      world: { snapshot: () => ({ viewport: { width: screen.width, height: screen.height, dpr: 1 }, surfaces: screen.surfaces, floor: { y: screen.height - 20, ...screen.floor }, home: screen.home, occluders: screen.occluders, ...(screen.over && { over: screen.over }), ...(screen.keepFree && { keepFree: true }), ...(screen.layered && { layered: true, attacksInFront: screen.attacksInFront }) }), ...host.world },
      input: host.input ?? { subscribe(fn) { send = fn; return () => { send = () => {}; }; } },
      clock: { now: readClock, requestFrame: fn => { frames.set(++serial, fn); return serial; }, cancelFrame: id => { frames.delete(id); } },
      ...(weather && { weather }), ...(storage && { storage }),
      options: { size, alive, companions: companionsHere, language: 'en', ...options },
    });
    world.runtime = runtime;
    if (process.env.MODES_IN_FORCE) runtime.setModes?.({ taken: true }, { inForce: true });
    host.bind?.(runtime);
    runtime.start();
  } catch (e) { await world.close(); throw e; }
  return world;
}
