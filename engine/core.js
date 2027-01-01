// Shared helpers, the drawing surface and the action clock.

import { cut, puppetOf } from './records.js';
export { during, admit, effect, why, doing, may, refusal } from './records.js';
import { clockNow, frame, cancelFrame } from './clock.js';
export { clockNow, frame } from './clock.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const rand = (a, b) => a + Math.random() * (b - a);
export const chance = p => Math.random() < p;
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOut = t => 1 - (1 - t) * (1 - t);

export function hash(a, b, c) {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function weighted(items, weightOf) {
  const total = items.reduce((s, it) => s + weightOf(it), 0);
  if (total <= 0) return null;
  let k = Math.random() * total;
  for (const it of items) if ((k -= weightOf(it)) <= 0) return it;
  return items[items.length - 1];
}

// One place for the canvas and the person's size choice, so every module reads the same values.
// S is screen pixels per crab pixel. unit is canvas pixels per size step (the host's pixelScale,
// runtime/README.md): S is the person's size times unit, rounded to whole pixels. dpr is how many pixels the
// canvas has for a point of the page, as its world says; null when it doesn't, or without a runtime.
export const env = { ctx: null, W: 0, H: 0, S: 5, MIN_S: 2, MAX_S: 8, READ_S: 3, unit: 1, dpr: null };
// The same for whoever makes a picture first and then puts it on the canvas, or keeps to whole pixels there: the canvas's own,
// which a host can give fewer than the screen has, else the screen's.
export const density = () => env.dpr ?? ((globalThis.window ?? globalThis).devicePixelRatio || 1);
// Where the edge of a square goes that is drawn half a square off: on a whole pixel of the canvas, else it is soft and a row of
// them shows its seams. (Where a point has no whole number of pixels, as in a page that is zoomed, it stays where it is.)
export const onPixel = (v, d = density()) => (Number.isInteger(d) ? Math.round(v * d) / d : v);
// The scale for words that stand on their own and are there to be read (a speech bubble, a sign, a note, a number that
// pops up): `s`, but on a screen set smaller than READ_S at least that size's, so that they can still be read. What is
// written on a thing keeps the thing's scale. Words that stand `d` pixels of `s` over something begin a few rows of
// `readable(s) - s` higher, so that they still end over it. (A host that draws its pictures as small as they have to be
// sets READ_S to 0: the gallery, the editor's films.)
export const readable = (s = env.S) => { const least = Math.round(env.READ_S * env.unit); return env.S < least ? Math.max(s, least) : s; };

// Each companion runs one action at a time. A run token g = { me, n } belongs to one run of
// one companion. Wake its waits when replaced, even if the clock is paused. Only those waits
// end early: drawing, timers and everybody else's actions still wait for a frame.
export class Cancelled extends Error {}
const runs = new WeakMap();
export function startRun(me) {
  if (!import.meta.companionsEmbed) me.around?.end();          // (an animation with things in it: scenes.js)
  cut(me);
  const old = runs.get(me);
  me.gen = (me.gen || 0) + 1;
  if (old) {
    old.cancelled = true;
    for (const wake of old.waiting) wake();
  }
  const g = { me, n: me.gen, began: me.gen, waiting: new Set() };
  runs.set(me, g);
  return g;
}
export const isCurrent = g => g.n === g.me.gen;
// Whether a person has put its companion somewhere since this run began, or it was off the screen: from there nothing moves it any
// more, however much it did in between. Whoever gives somebody back a place, or takes it down from one, asks this as it does.
// (The run's own number: a part of it that has been stopped has none.)
export const putSince = g => g.me.placedIn >= g.began;
// Stops a run here if its companion has something else to do by now, before anything of it is changed:
// a script for two (runtime/index.js: runGroup) may have waited for the other one until now, and its
// next wait for this one would only notice once the companion has lost its spot or has a bubble up.
export function still(g) { if (!isCurrent(g)) throw new Cancelled(); }
// A shared token waits on all those whose departure ends its part (asOne, ledBy).
export const nextFrame = g => new Promise(resolve => {
  const needs = g.needs || [g];
  if (needs.some(run => run.cancelled)) { resolve(); return; }
  const done = () => {
    for (const run of needs) run.waiting?.delete(wake);
    resolve();
  };
  const wake = () => { cancelFrame(id); done(); };
  const id = frame(done);
  for (const run of needs) run.waiting?.add(wake);
});
// A companion made for a moment (a hatchling, a summoned creature) waits on its maker's run.
export const puppetRun = (g, me, fight = false) => {
  puppetOf(me, g);
  return {
    me, needs: g.needs || [g], get n() { return isCurrent(g) ? me.gen : -1; },
    duel: fight && g.duel, get tempo() { return fight ? g.tempo : undefined; },
  };
}
// (waits and ranAt: how many of its waits are open, and when the last one ended. In a script for several
// they tell whose part threw: whosePart in runtime/index.js.)
export async function tick(g) {
  const { me } = g;
  me.waits = (me.waits || 0) + 1;
  await nextFrame(g);
  me.waits--; me.ranAt = clockNow();
  if (g.n !== me.gen) throw new Cancelled();
}

// A run token for a part of a move that stop() can cut short: g's own (its companion, its tempo),
// but once stop() says so its next frame throws Cancelled, as if a new run had begun. The move
// catches that and goes on with g (chase in pointer-moves.js does: it stops where it is).
export const stoppable = (g, stop) => Object.create(g, { n: { get: () => (stop() ? NaN : g.n) } });
// A script for a few who do something with each other, over for all of them as soon as one is taken away
// (picked up, sent off the screen, its place gone): every token given to it stops, even between frames, so
// the script cleans up before the one that left starts on something new, and nothing it does to a friend
// comes too late.
const linked = (g, needs) => Object.assign(stoppable(g, () => !needs.every(isCurrent)), { needs });
export const asOne = script => tokens => script(tokens.map(g => linked(g, tokens)));
// The same, but it goes on without a friend that leaves (its own waits end, the script looks at isCurrent before
// it touches it): only when the first one leaves, whose thing it is, it's over for all.
export const ledBy = script => ([g, ...friends]) => script([g, ...friends.map(f => linked(f, [g, f]))]);

// ...and one for a part that goes quicker than the rest: `pace` of its time (0.5: twice as quick; a function is read live).
export const paced = (g, pace) => Object.create(g, { tempo: { get: () => (g.tempo ?? 1) * (typeof pace === 'function' ? pace() : pace) } });

// Whose fault an error is, where several do something together (the runtime takes that one off the
// screen: runtime/index.js). theirs(fn) is fn for one companion of several, noting on whatever it
// throws that it was this one's part; the first note stays. Being cut short is nobody's fault.
const faults = new WeakMap();
export const faultOf = e => faults.get(e) ?? null;
function blame(e, me) {
  if (e instanceof Error && !(e instanceof Cancelled) && !faults.has(e)) faults.set(e, me);
  return e;
}
export const theirs = fn => (me, ...rest) => {
  const failed = e => { throw blame(e, me); };
  try {
    const result = fn(me, ...rest);
    return result instanceof Promise ? result.catch(failed) : result;
  } catch (e) { return failed(e); }
};

// A token can carry a tempo: its waits and animations take that many times as long (a god's
// attacks in a duel: fights.js).
export async function wait(ms, g) { const end = clockNow() + ms * (g.tempo ?? 1); while (clockNow() < end) await tick(g); }

// Runs fn(t) every frame for t from 0 to 1 over ms.
export async function animate(ms, g, fn) {
  const t0 = clockNow();
  for (;;) {
    await tick(g);
    const t = Math.min(1, (clockNow() - t0) / (ms * (g.tempo ?? 1)));
    fn(t);
    if (t >= 1) return;
  }
}
