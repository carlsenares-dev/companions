// The real weather (engine/weather/) with real companions on a made-up desktop, for tests of what they do to the snow: frames of any length,
// windows that move, and how high the snow lies everywhere. Nothing is painted; how often each heap's picture was made is counted.
//
//   const page = await open({ a: [100, 300, 700, 700] });       windows as [left, top, right, bottom], from the back to the front
//   await page.lie();                                           a shower goes by, its flakes, too: from now on the snow only lies, as deep as it can everywhere
//   const fox = page.add('fox', 'a:top', 200);
//   const before = page.depths('a:top');
//   await page.walk(fox, 500, 33);                              along its surface, in frames of 33 ms (or [16, 48, ...] in turn)
//   page.pressed('a:top', before);                              the columns that lie lower than before
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const nothing = () => {};
// (Takes every call and keeps no picture, only how often it was wiped to be drawn anew; one that is put in pixel by pixel, in pieces from the left, counts once.)
class Canvas {
  constructor() { this.w = this.h = 300; this.redrawn = 0; const own = { canvas: this, globalAlpha: 1, clearRect: () => { this.redrawn++; }, putImageData: (_, x) => { if (!x) this.redrawn++; }, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) }; this.ctx = new Proxy(own, { get: (t, k) => (k in t ? t[k] : nothing), set: (t, k, v) => { t[k] = v; return true; } }); }
  get width() { return this.w; } set width(v) { this.w = v; this.redrawn++; }
  get height() { return this.h; } set height(v) { this.h = v; }
  getContext() { return this.ctx; }
  addEventListener() {}
}
globalThis.document ??= { createElement: () => new Canvas() };
globalThis.window ??= { devicePixelRatio: 1 };

const { env, startRun, isCurrent, Cancelled } = await import('../../engine/core.js');
const { useClock } = await import('../../engine/clock.js');
const { hooks } = await import('../../engine/hooks.js');
const world = await import('../../engine/world.js');
const { drawStage, drawStageFront, props } = await import('../../engine/stage.js');
const fx = await import('../../engine/particles.js');
const { cast, makeCompanion, drawCompanion, morph, snapShape, spotPoint, scaleOf } = await import('../../engine/companion.js');
const { arrive, travelTo } = await import('../../engine/travel.js');
const { loadAbilities } = await import('../../engine/abilities.js');
const { createWeather } = await import('../../engine/weather/index.js');
const { SNOW_WEATHER } = await import('../../engine/weather/snow.js');
const { evenDrifts, layOn } = await import('./snow-lays.mjs');
export { env, hooks, world, cast, drawCompanion, startRun, Cancelled };

const companions = new URL('../../companions/', import.meta.url);
export const ids = JSON.parse(readFileSync(new URL('index.json', companions), 'utf8'));
export const designOf = id => JSON.parse(readFileSync(new URL(`${id}/design.json`, companions), 'utf8'));
const designs = {};

export const S = 4, W = 1600, H = 900, FLOOR_Y = H - 60, SECOND = 1000, MINUTE = 60 * SECOND, NOON = Date.UTC(2026, 11, 22, 12);
export const ASKED = 'only when asked for';                  // (no word for how often: no shower of its own)

let page = null, uneven = () => {};
export function close() { page?.weather.destroy(); page = null; uneven(); uneven = () => {}; cast.length = 0; props.clear(); fx.clear?.(); useClock(null); }

// more: { surfaces, undersides, home }, whatever else the host reports; make: another canvas for the page. deep: about so many units lie everywhere after a shower (null: the drifts it has
// everywhere else, of all heights, and at the bottom bare ground between them). wall, chosen: a page that begins at that time, with that chosen already.
export async function open(windows = {}, more = {}) {
  close();
  if (more.deep !== null) uneven = evenDrifts(SNOW_WEATHER, more.deep ?? 5);
  let at = 1000, frames = [], timers = [];
  const real = Math.random, errors = [];
  Math.random = randomFrom(seedOf('snow'));
  useClock({ now: () => at, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ at: at + ms, cb }) });
  const boxes = () => Object.entries(windows).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l, t, r, b }));
  world.initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, ceiling: 0, floor: { x1: 0, x2: W, y: FLOOR_Y, z: 99 }, occluders: boxes(), undersides: more.undersides ?? [], home: more.home,
    surfaces: [...boxes().map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })), ...(more.surfaces ?? [])] }) });
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  Object.assign(env, { ctx: canvas.getContext('2d'), S, W, H });
  const surface = on => world.discoverLedges().find(ledge => ledge.id === on);
  const mine = page = { canvas, errors, wall: more.wall ?? NOON,
    get now() { return at; },
    get windows() { return windows; },
    see(next) { windows = next; },
    surface,
    // One frame as the runtime has them (runtime/index.js): the world is read, the weather steps, whoever rests goes along with its place, all is
    // drawn, and then those that are busy move on.
    async frame(ms = 33, wallMs = ms) {
      at += ms; mine.wall += wallMs;
      const due = frames; frames = [];
      world.refreshWorld();
      weather.step(at);
      for (const me of cast) { morph(me, at); if (me.anchor && !me.moving) { const spot = spotPoint(me, me.anchor); if (spot) { me.x = spot.x; me.y = spot.y; } } }
      mine.draw();
      for (const timer of timers.filter(one => one.at <= at)) { timers.splice(timers.indexOf(timer), 1); timer.cb(); }
      for (const go of due) go(at);
      await setImmediate();
    },
    draw() {
      env.ctx.clearRect(0, 0, W, H);
      drawStage(at, () => weather.drawBehind(at));
      for (const me of cast) { for (const baby of me.babies) drawCompanion(baby.c, at); drawCompanion(me, at); }
      weather.drawFeet(at); drawStageFront(at); fx.draw(at); weather.drawFront(at);
    },
    async play(ms, each = 33) { const steps = [each].flat(); for (let t = 0, i = 0; t < ms; i++) { const step = Math.min(ms - t, steps[i % steps.length]); await mine.frame(step); t += step; } },
    // So much time of the weather goes by in few frames.
    async pass(ms, step = 1900) { for (let left = ms; left > 0; left -= step) await mine.frame(33, Math.min(step, left)); },
    // (With snow at the bottom, too: its switch is off for whoever hasn't touched it.)
    snow: (more = {}) => weather.set({ kind: 'snow', often: ASKED, started: mine.wall, bottom: true, ...more }),
    off: () => weather.set({ kind: 'off', often: ASKED, started: 0 }),
    // (Under a window little comes down, so what can lie there is laid.)
    async lie() { mine.snow(); await mine.pass(5 * MINUTE + SECOND); for (const ledge of world.discoverLedges()) if (hooks.weather.depthAt) layOn(hooks.weather, ledge, S); await mine.play(20 * SECOND, 100); },
    // Puts one down where it stands, x page pixels from the left; `size` as the person chooses it (-2 to 2).
    add(id, on, x, { size = 0, moves = {} } = {}) {
      const me = makeCompanion(designs[id], S);
      Object.assign(me, { size, does: moves }); me.s = scaleOf(me);
      cast.push(me);
      mine.stand(me, on, x);
      return me;
    },
    stand(me, on, x, rest = 'stand') { const ledge = surface(on); arrive(me, { ledge, dx: x - ledge.geom().x1, rest }); snapShape(me); },
    // One does something: script(g), until it is through.
    async act(me, script, each = 33) {
      let done = false, failed = null;
      const g = startRun(me), steps = [each].flat();
      script(g).then(() => { done = true; }, e => { done = true; if (!(e instanceof Cancelled)) failed = e; });
      for (let i = 0; !done; i++) { if (i > 20000) throw new Error('it never ends'); await mine.frame(steps[i % steps.length]); }
      if (failed) throw failed;
    },
    // Along what it stands on, and a moment longer until it stands there as ever.
    async walk(me, x, each = 33) { const { ledge } = me.anchor; await mine.act(me, g => travelTo({ ledge, dx: x - ledge.geom().x1, rest: 'stand' }, g, 'walk'), each); await mine.play(600, each); },
    // How high the snow lies in every column of the page along a surface.
    depths(on) { const ledge = surface(on); return Array.from({ length: Math.ceil(W / S) }, (_, c) => hooks.weather.depthAt(ledge, (c + 0.5) * S)); },
    pressed: (on, before) => mine.depths(on).flatMap((h, c) => (h < before[c] - 0.3 ? [c] : [])),
  };
  const weather = mine.weather = createWeather({ cast: () => cast, idle: () => 0, saving: () => false, wallNow: () => mine.wall, report: e => errors.push(e) });
  if (more.chosen) weather.set({ kind: 'snow', bottom: true, started: 0, ...more.chosen });
  await mine.frame();
  Math.random = real;
  return mine;
}
// The companions a test uses, with all they can do.
export async function bring(...who) { for (const id of who) designs[id] ??= designOf(id); await loadAbilities(Object.fromEntries(who.map(id => [id, designs[id]]))); }
// Columns side by side as [from, to): prints and grooves.
export const runsOf = columns => { const runs = []; for (const c of columns) if (runs.at(-1)?.[1] === c) runs.at(-1)[1]++; else runs.push([c, c + 1]); return runs; };
