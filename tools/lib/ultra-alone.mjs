// A big attack alone on a stand-in screen, no browser: play() runs it from beginning to end, or until it is cut short, and says what came of it;
// nothingLeft() checks that nothing of it stays behind. For the attacks of one companion (ultra-clawd.test.mjs, ultra-ultrathink.test.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

// Canvases that draw nothing. The screen's counts what it is asked to paint, and those a move makes for its own drawings what goes into them.
let painted = 0, made = 0;
const context = () => new Proxy({ globalAlpha: 1, imageSmoothingEnabled: true }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => Object.assign(context(), { fillRect: () => { made++; } }) }) };
globalThis.window = { devicePixelRatio: 1 };
const count = (...at) => { painted++; assert.ok(at.every(v => typeof v !== 'number' || Number.isFinite(v)), `painted at ${at}`); }, level = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const screenContext = () => Object.assign(context(), { fillRect: count, drawImage: count, getTransform: () => level });   // (squares of a color in a row count as one, as they are painted)

const { useClock } = await import('../../engine/clock.js'), { env, startRun, Cancelled } = await import('../../engine/core.js');
const { initWorld, FLOOR, discoverLedges } = await import('../../engine/world.js'), { props, drawStage, drawStageFront } = await import('../../engine/stage.js');
const { cast, makeCompanion, drawCompanion, morph, snapShape, spotPoint } = await import('../../engine/companion.js'), { arrive } = await import('../../engine/travel.js');
const { layOver, inSkin } = await import('../../engine/look-over.js'), fx = await import('../../engine/particles.js');
const design = id => JSON.parse(readFileSync(new URL(`../../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['clawd', 'ares', 'terminal', 'duck', 'chrome', 'bit', 'cerberus', 'ferris', 'ghost'].map(id => [id, design(id)]));

export const SMALL = { W: 760, H: 480, S: 3 }, LARGE = { W: 1920, H: 1080, S: 4 };
export const HIGH = 'high';                                         // a window near the top, in the middle
// Whoever does it (`move`, the attack; `kind`: what its prop is called) at `x` (of the screen's width) and its targets, on a pretend clock.
// cut: the ms after which it is told to do something else.
// kinds: who they are, in turn. watch(prop, now, others): asked with every picture.
export async function play({ W, H, S, x = 0.4, on = 'floor', foes = [0.7], move, who = 'clawd', kind = null, skin = null, evil = false, cut = Infinity, kinds = ['terminal', 'duck', 'chrome', 'bit'], watch = null, accepts = () => true, slips }) {
  let now = 1000, frames = [], timers = [];
  const errors = [], failed = e => errors.push(e), random = Math.random;
  Math.random = randomFrom(seedOf(`${W}:${x}:${foes}`));
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ cb, at: now + ms }) });
  process.on('unhandledRejection', failed);
  try {
    const high = { id: 'w', kind: 'edge', x1: W * 0.25, x2: W * 0.75, y: Math.round(H * 0.2) };
    Object.assign(env, { ctx: screenContext(), W, H, S, dpr: 1 });
    initWorld({ snapshot: () => ({ surfaces: [high], occluders: [], floor: { y: H - 6, x1: 0, x2: W }, viewport: { width: W, height: H } }) });
    props.clear(); fx.clear();
    const put = (id, at, where) => {
      const c = makeCompanion(designs[id], S), ledge = where === HIGH ? discoverLedges({ byHand: true }).find(l => l.id === 'w') : FLOOR;
      assert.ok(ledge, 'the window is there');
      arrive(c, { ledge, dx: at * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
      return c;
    };
    const me = put(who, x, on), others = foes.map((at, i) => (Array.isArray(at) ? put('bit', ...at) : put(kinds[i % kinds.length], at, 'floor')));
    cast.splice(0, cast.length, ...others, me);
    if (skin) layOver(me, inSkin(skin));
    if (evil) me.evil = { until: Infinity, chased: new Set() };
    const state = () => ({ look: me.look, pose: JSON.stringify({ ...me.pose, blink: false }), rot: me.rot, s: me.s, jump: me.jump, bob: me.bob, tint: me.tint ?? null, moving: !!me.moving, alpha: me.alpha, x: Math.round(me.x * 100), y: me.y, at: Math.round(me.anchor.dx * 100) });
    let worst = 0, most = 0;
    const step = async (ms = 16) => {
      now += ms;
      for (const cb of frames.splice(0)) cb(now);
      for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
      await setImmediate();
      for (const c of cast) { c.gen ??= 0; morph(c, now); const q = c.anchor && !c.moving && spotPoint(c, c.anchor); if (q) { c.x = q.x; c.y = q.y; } }
      painted = made = 0;
      drawStage(now); for (const c of cast) drawCompanion(c, now); drawStageFront(now); fx.draw(now);
      if (watch) for (const p of props) if (p.kind === kind) watch(p, now, others);
      worst = Math.max(worst, painted); most = Math.max(most, painted + made);
    };
    await step();
    const before = state(), t0 = now, struck = [], strike = foe => {
      struck.push({ foe, at: now - t0, down: !!foe.anchor && !foe.moving && !foe.jump });
      return accepts(foe, now);
    };
    let over = null, wrong = null;
    move.ultra(startRun(me), others, strike, slips).then(() => { over = now - t0; }, e => { over = now - t0; if (!(e instanceof Cancelled)) wrong = e; });
    while (over === null && now - t0 < Math.min(cut, 30000)) {
      // (Until it is struck a target backs away, as in a fight.)
      others.forEach((o, i) => { if (o.anchor && !struck.some(q => q.foe === o) && now - t0 < 2000 && o.x > 20 * S && o.x < W - 20 * S) o.anchor = { ...o.anchor, dx: o.anchor.dx + (i % 2 ? -0.2 : 0.2) }; });
      await step();
    }
    if (over === null) startRun(me);                         // (it is told to do something else)
    const places = () => others.map(o => ({ x: o.x, y: o.y - o.jump }));
    let was = places(), leap = 0;
    for (let i = 0; i < 4 && (cut < Infinity || over === null); i++) { await step(); const is = places(); leap = Math.max(leap, ...is.map((q, k) => Math.hypot(q.x - was[k].x, q.y - was[k].y))); was = is; }
    const after = state(), left = [...props].some(p => p.kind === kind);
    for (let i = 0; i < 220; i++) await step(40);              // (what was thrown up comes down, and whoever was up there)
    if (wrong) throw wrong;
    return { struck, others, leap, stands: others.map(o => [!!o.anchor && !o.moving, o.jump, o.tint ?? null, o.pose.armL, Math.round(o.y)]), over, worst, most, before, after, left, stays: [[...props].map(p => p.kind), fx.count()], errors };
  } finally { useClock(null); Math.random = random; process.off('unhandledRejection', failed); cast.length = 0; }
}

export const nothingLeft = (got, said) => {
  assert.deepEqual(got.after, got.before, said);
  assert.equal(got.left, false, `${said}: its things are gone at once`);
  assert.deepEqual(got.stays, [[], 0], `${said}: and soon all it threw up`);
  assert.deepEqual(got.errors.map(String), [], said);
  for (const [stands, jump, tint, arm] of got.stands) assert.deepEqual([stands, jump, tint, arm], [true, 0, null, 'side'], `${said}: they stand somewhere again`);
};
// How far two are from each other, in pixels: 0 or less where the boxes round them meet.
export const between = (a, b) => {
  const [p, q] = [a, b].map(({ x, y, jump, s, shape }) => ({ x, y: y - (jump || 0), wide: shape.bw * s / 2, high: (shape.bh + shape.leg) * s }));
  return Math.max(Math.abs(p.x - q.x) - p.wide - q.wide, p.y - p.high - q.y, q.y - q.high - p.y);
};
export const eight = [0.05, 0.16, 0.28, 0.5, 0.62, 0.74, 0.86, 0.95];
export const PLACES = {
  'to its right': { x: 0.3, foes: [0.75] }, 'to its left': { x: 0.7, foes: [0.25] }, 'right beside it': { x: 0.4, foes: [0.46] },
  'one high above': { x: 0.3, foes: [[0.5, HIGH]] }, 'it is high up itself': { x: 0.4, on: HIGH, foes: [0.8] }, 'both high up': { x: 0.35, on: HIGH, foes: [[0.6, HIGH]] },
  'one at the edge': { x: 0.5, foes: [0.985] }, 'it stands at the edge': { x: 0.02, foes: [0.5] },
  'three': { x: 0.4, foes: [0.1, 0.6, [0.6, HIGH]] }, 'eight': { x: 0.4, foes: eight },
};
