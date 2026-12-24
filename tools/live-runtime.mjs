// The real runtime in Node, for tests: a canvas that only remembers which colors were painted, a
// pretend clock moved on frame by frame, the same chance every time, and a floor to stand on. Import it before the engine.
//   const live = await startLive({ designs: { bit: design('bit') }, options: { companions: ['bit'] } });
//   await live.step(30);
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

class PaintedContext {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() { this.colors = new Set(); this.saved = 0; this.fillStyle = '#000000'; this.globalAlpha = 1; }
  save() { this.saved++; }
  restore() { this.saved--; }
  clearRect() { this.colors.clear(); }
  fillRect() { if (this.globalAlpha > 0) this.colors.add(this.fillStyle); }
  drawImage(canvas) { if (this.globalAlpha > 0) for (const c of canvas.getContext('2d').colors) this.colors.add(c); }
  getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
}
for (const name of ['setTransform', 'transform', 'translate', 'rotate', 'scale', 'beginPath', 'closePath', 'rect', 'clip', 'moveTo',
  'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'fill', 'stroke', 'strokeRect', 'putImageData']) PaintedContext.prototype[name] = () => {};
export class PaintedCanvas {
  constructor() { this.ctx = new PaintedContext(this); this.w = 300; this.h = 150; this.style = {}; }
  set width(v) { this.w = v; this.ctx.reset(); }
  get width() { return this.w; }
  set height(v) { this.h = v; this.ctx.reset(); }
  get height() { return this.h; }
  getContext() { return this.ctx; }
}
globalThis.document = { createElement: () => new PaintedCanvas() };
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;

const { createRuntime } = await import('../runtime/index.js');

export const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));

// A clock for createRuntime that only moves when it's told to: step(n) draws n frames, 33 ms apart, and
// lets everything they set off run in between; until(done) steps until that is true, or false after `most`.
export function pretendClock() {
  let time = 1000, id = 0;
  const callbacks = new Map();
  const step = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      time += 33;
      const batch = [...callbacks.values()]; callbacks.clear();
      for (const cb of batch) cb(time);
      await setImmediate();
    }
  };
  const until = async (done, most = 900) => { for (let i = 0; i < most && !done(); i++) await step(); return !!done(); };
  return { step, until, now: () => time,
    clock: { now: () => time, requestFrame: cb => { callbacks.set(++id, cb); return id; }, cancelFrame: n => callbacks.delete(n) } };
}

// step(n) draws n frames, 33 ms apart, and lets everything they set off run in between. `changes` are
// the runtime's `change` events, `errors` what it reported to the console. `saved` is what the storage
// holds at the start ({ key: string }), and afterwards the storage itself. input(event) is a person's; `released` are the
// pointers the runtime let go of itself. `through` can put a host's own input between that and the runtime. `screen` is what
// the world says there is: put new lists in it to move or close a window.
export async function startLive({ designs, through = input => input, surfaces = [], undersides = [], occluders = [], home = null, dpr = 1, saved: before = {}, ...rest }) {
  const { clock, step, until } = pretendClock();
  const changes = [], errors = [], released = [], saved = new Map(Object.entries(before)), consoleError = console.error;
  const random = Math.random, putBack = () => { console.error = consoleError; Math.random = random; };
  console.error = e => { errors.push(e); };
  Math.random = randomFrom(seedOf(Object.keys(designs).join()));
  const canvas = new PaintedCanvas(), screen = { viewport: { width: 1200, height: 800, dpr }, surfaces, undersides, occluders };
  let input = null;
  const runtime = await createRuntime({ canvas, designs, ...rest, clock,
    input: through({ subscribe: listener => { input = listener; return () => { input = null; }; }, release: id => released.push(id) }),
    storage: { get: key => saved.get(key) ?? null, set: (key, value) => saved.set(key, value) },
    world: { snapshot: () => ({ home, ...screen }) } }).catch(e => { putBack(); throw e; });
  runtime.on('change', change => changes.push(change));
  runtime.start();
  const stop = async () => {
    const gone = runtime.destroy();
    for (let i = 0; i < 20; i++) await step();
    await gone;
    putBack();
  };
  return { runtime, canvas, screen, changes, errors, released, saved, step, until, stop, input: event => input?.(event), all: runtime.inspect.all, cast: runtime.inspect.cast,
    failed: () => changes.filter(c => c.type === 'failed'), painted: color => canvas.ctx.colors.has(color) };
}
