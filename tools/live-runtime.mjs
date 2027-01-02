// The real runtime in Node, for tests: a canvas that only remembers which colors were painted (and where, once a test asks: marks), a
// pretend clock moved on frame by frame, the same chance every time, and a floor to stand on. Import it before the engine.
//   const live = await startLive({ designs: { bit: design('bit') }, options: { companions: ['bit'] } });
//   await live.step(30);
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

class PaintedContext {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() { this.colors = new Set(); this.saved = 0; this.fillStyle = '#000000'; this.globalAlpha = 1; this.at = [1, 0, 0, 1, 0, 0]; this.path = []; this.clips = []; this.kept = []; if (this.marks) this.marks = []; }
  save() { this.saved++; this.kept.push([this.at, this.clips]); }
  restore() { this.saved--; const was = this.kept.pop(); if (was) [this.at, this.clips] = was; }
  clearRect() { this.colors.clear(); if (this.marks) this.marks = []; }
  fillRect(x, y, w, h) { if (this.globalAlpha > 0) { this.colors.add(this.fillStyle); this.mark(x, y, w, h); } }
  drawImage(canvas, ...to) {
    if (!(this.globalAlpha > 0)) return;
    for (const c of canvas.getContext('2d').colors) this.colors.add(c);
    const [x, y, w = canvas.width, h = canvas.height] = to.length > 4 ? to.slice(4) : to;
    this.mark(x, y, w, h);
  }
  // `marks`, null unless a test puts a list there: where something was painted since the last clearRect, { l, t, r, b } each on the
  // page (around what is turned), only as much of it as the clips leave. They go by rectangles, any other shape clips nothing here.
  marks = null;
  mark(...box) {
    if (!this.marks) return;
    let left = [this.box(...box)];
    for (const clip of this.clips) left = left.flatMap(q => clip.map(c => ({ l: Math.max(q.l, c.l), t: Math.max(q.t, c.t), r: Math.min(q.r, c.r), b: Math.min(q.b, c.b) })).filter(p => p.l < p.r && p.t < p.b));
    this.marks.push(...left);
  }
  box(x, y, w, h) {
    const [a, b, c, d, e, f] = this.at, xs = [], ys = [];
    for (const [p, q] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { xs.push(a * p + c * q + e); ys.push(b * p + d * q + f); }
    return { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
  }
  setTransform(...m) { this.at = m; }
  resetTransform() { this.at = [1, 0, 0, 1, 0, 0]; }
  transform(a, b, c, d, e, f) { const [A, B, C, D, E, F] = this.at; this.at = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(angle) { const cos = Math.cos(angle), sin = Math.sin(angle); this.transform(cos, sin, -sin, cos, 0, 0); }
  beginPath() { this.path = []; }
  rect(...box) { this.path?.push(this.box(...box)); }
  clip() { if (this.path) this.clips = [...this.clips, this.path]; }
  getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return this.getImageData(0, 0, w, h); }
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
}
for (const name of ['closePath', 'fill', 'stroke', 'strokeRect', 'putImageData']) PaintedContext.prototype[name] = () => {};
for (const name of ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse']) PaintedContext.prototype[name] = function () { this.path = null; };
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

// A clock for createRuntime that only moves when it's told to: step(n, ms) draws n frames, 33 ms apart or `ms`, and
// lets everything they set off run in between; until(done) steps until that is true, or false after `most`.
// pass(ms) lets time go by without a frame.
export function pretendClock() {
  let time = 1000, id = 0;
  const callbacks = new Map();
  const step = async (n = 1, ms = 33) => {
    for (let i = 0; i < n; i++) {
      time += ms;
      const batch = [...callbacks.values()]; callbacks.clear();
      for (const cb of batch) cb(time);
      await setImmediate();
    }
  };
  const until = async (done, most = 900) => { for (let i = 0; i < most && !done(); i++) await step(); return !!done(); };
  return { step, until, pass: ms => { time += ms; }, now: () => time,
    clock: { now: () => time, requestFrame: cb => { callbacks.set(++id, cb); return id; }, cancelFrame: n => callbacks.delete(n) } };
}

// step(n) draws n frames, 33 ms apart, and lets everything they set off run in between. `changes` are
// the runtime's `change` events, `errors` what it reported to the console. `saved` is what the storage
// holds at the start ({ key: string }), and afterwards the storage itself. input(event) is a person's; `released` are the
// pointers the runtime let go of itself. `through` can put a host's own input between that and the runtime. `screen` is what
// the world says there is: put new lists in it to move or close a window.
export async function startLive({ designs, through = input => input, surfaces = [], undersides = [], occluders = [], home = null, dpr = 1, saved: before = {}, ...rest }) {
  const { clock, step, until, pass } = pretendClock();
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
  return { runtime, canvas, screen, changes, errors, released, saved, step, until, pass, stop, input: event => input?.(event), all: runtime.inspect.all, cast: runtime.inspect.cast,
    failed: () => changes.filter(c => c.type === 'failed'), painted: color => canvas.ctx.colors.has(color) };
}
