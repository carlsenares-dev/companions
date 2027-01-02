// A small stage for tests of moves with several companions, windows that go away and runs that are
// cut short: the real engine on a pretend clock, without a browser. What the runtime does around a
// move (runtime/index.js: run, settle, playWith, follow) is done here in a few lines.
import { BoundsCanvas } from './bounds-canvas.mjs';
import { seedOf, randomFrom } from '../../preview/gallery/random.js';
import { setImmediate } from 'node:timers/promises';

globalThis.document ??= { createElement: () => new BoundsCanvas() };
globalThis.window ??= { devicePixelRatio: 1 };

const { env, startRun, Cancelled, clamp } = await import('../../engine/core.js');
const { useClock } = await import('../../engine/clock.js');
const { makeCompanion, drawWhole, morph, snapShape, spotPoint, spotScale, cast, resetPose, applyRest } = await import('../../engine/companion.js');
const { initWorld, refreshWorld, discoverLedges, discoverUndersides, FLOOR, surfaceBelow } = await import('../../engine/world.js');
const { arrive, fallDown } = await import('../../engine/travel.js');
const { props, clearProps, drawStage, drawStageFront } = await import('../../engine/stage.js');
const { hooks } = await import('../../engine/acts.js');
const { lookFor, skinEffects } = await import('../../engine/skins.js');
const { loadAbilities, ability } = await import('../../engine/abilities.js');
const fx = await import('../../engine/particles.js');

export { env, props, cast, fx, hooks, ability, loadAbilities, FLOOR, spotPoint, Cancelled };

let began = 0;                  // (each stage begins an hour after the last: what waits its turn is due again)

// windows: [{ id, x1, x2, rise, foot, sit }] in companion pixels at scale s (rise: how high its top is above the floor;
// sit false: only for standing, like a website's line of text; more: what else its surface says, in screen pixels: { room }).
// (under: somebody can hang from its bottom edge, which is `foot` above the floor: add(design, 'under:' + id, x, { rest: 'hang' }).)
// ceiling: where the screen begins, in screen pixels.
// rest: the stretches of the floor nothing passes under, [[x1, x2], ...] in companion pixels (a page's; else all of it).
// canvas: what it is drawn on, where that isn't only measured (LoggedCanvas in logged-canvas.mjs).
// start: the clock's time it begins at, for two stages with the same time (or later than all before).
export function makeStage({ seed = 'a', s = 4, w = 300, h = 160, windows = [], rest = null, ceiling, fps = 60, start: at, canvas = new BoundsCanvas() }) {
  let t = at ?? (began += 3600000), frames = [], timers = [], id = 0;
  const realRandom = Math.random;
  Math.random = randomFrom(seedOf(String(seed)));
  useClock({ now: () => t, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: t + ms, id: ++id }); return id; } });
  Object.assign(env, { ctx: canvas.getContext('2d'), S: s, W: w * s, H: h * s, MIN_S: 1, MAX_S: 8, unit: 1 });
  props.clear(); fx.clear(); cast.length = 0;
  const wins = windows.map(q => ({ foot: 0, ...q })), floor = () => env.H - 6 * s, errors = [];
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, ceiling, floor: { y: floor(), x1: 0, x2: env.W, ...(rest && { rest: rest.map(q => q.map(x => x * s)) }) },
    surfaces: wins.map(q => ({ id: q.id, ownerId: 'win:' + q.id, kind: q.kind || 'edge', x1: q.x1 * s, x2: q.x2 * s, y: floor() - q.rise * s, ...(q.sit === false && { sit: false }), ...q.more })),
    undersides: wins.filter(q => q.under).map(q => ({ id: 'under:' + q.id, ownerId: 'win:' + q.id, x1: q.x1 * s, x2: q.x2 * s, y: floor() - q.foot * s })),
    occluders: wins.map((q, i) => ({ id: 'win:' + q.id, l: q.x1 * s, r: q.x2 * s, t: floor() - q.rise * s, b: floor() - q.foot * s, z: i + 1 })) }) });
  const ledge = name => (name === 'floor' ? FLOOR : [...discoverLedges(), ...discoverUndersides()].find(l => l.id === name));

  function settle(me) {
    if (me.moving && me.dest && spotPoint(me, me.dest)) arrive(me, me.dest);
    Object.assign(me, { moving: false, dest: null, held: false });
    clearProps(me);
    if (me.anchor && !spotPoint(me, me.anchor)) me.anchor = null;
    if (!me.anchor) { const q = surfaceBelow(me.x, me.y - 1); arrive(me, { ledge: q.ledge, dx: clamp(me.x, q.g.x1 + 9 * s, Math.max(q.g.x1 + 9 * s, q.g.x2 - 9 * s)) - q.g.x1, rest: 'stand' }); }
    resetPose(me); applyRest(me, me.anchor); snapShape(me);
    Object.assign(me, { jump: 0, bob: 0, sink: 0 });
    me.pose.stride = 0;
  }
  const caught = e => { if (!(e instanceof Cancelled)) errors.push(e); };
  // How long a new run waits for the one it interrupts to clean up: as long as in the runtime.
  const STOP_WAIT = 250, stopped = me => Promise.race([me.running, new Promise(ok => { timers.push({ cb: ok, at: t + STOP_WAIT, id: ++id }); })]);
  // A run by itself, or of several together (playWith); each ends a run it interrupts, which cleans up first.
  function start(members, script, { snap = true, together = false } = {}) {
    const gs = members.map(me => Object.assign(startRun(me), together ? { together } : {})), before = Promise.all(members.map(stopped));
    const job = (async () => {
      await before;
      if (gs.some((g, i) => g.n !== members[i].gen)) return;
      members.forEach(me => { me.idle = false; if (snap) settle(me); });
      try { await script(together ? gs : gs[0]); } catch (e) { caught(e); }
      gs.forEach((g, i) => { if (members[i].gen === g.n) { if (together) start([members[i]], async () => {}); members[i].idle = true; } });
    })();
    for (const me of members) { me.running = job; me.busy = true; job.then(() => { if (me.running === job) me.busy = false; }); }
    return job;
  }
  hooks.playWith = (me, others, script) => {
    if (!others.length || !others.every(o => cast.includes(o) && o.idle && !o.held && !o.moving)) return false;
    start([me, ...others], script, { together: true });
    return true;
  };

  const stage = {
    s, wins, errors, now: () => t, ledge,
    add(design, at, x, { skin, block, rest = 'stand' } = {}) {
      const me = makeCompanion(design, s), l = ledge(at);
      me.look = lookFor(design, skin); me.block = block; me.idle = true;
      arrive(me, { ledge: l, dx: x * s - l.geom().x1, rest }); snapShape(me);
      cast.push(me);
      return me;
    },
    stand(me, spot) { arrive(me, spot); snapShape(me); },
    run: (me, action) => start([me], action),
    // Picked up (and held where it is) or let go again: it falls.
    pickUp(me) { me.gen++; me.anchor = null; me.moving = false; me.held = true; me.idle = false; clearProps(me); },
    letGo(me) { me.held = false; resetPose(me); me.pose.stride = 0; start([me], g => fallDown(g), { snap: false }); },
    leave(me) { me.gen++; clearProps(me); cast.splice(cast.indexOf(me), 1); },
    // ms of it, frame by frame; each() is asked every frame, and true ends it (me.busy: a run is going on).
    async play(ms, each, painted) {
      for (const end = t + ms; t < end;) {
        t += 1000 / fps;
        for (;;) {
          timers.sort((a, b) => a.at - b.at || a.id - b.id);
          if (!timers.length || timers[0].at > t) break;
          timers.shift().cb();
        }
        const now = frames; frames = [];
        for (const cb of now) cb(t);
        await setImmediate();
        refreshWorld?.();
        for (const me of cast) {
          if (me.anchor && !me.moving && !me.held) {
            const pt = spotPoint(me, me.anchor);
            if (pt) { me.x = pt.x; me.y = pt.y; } else { me.anchor = null; start([me], g => fallDown(g), { snap: false }); }
          }
          morph(me, t); skinEffects(me, t);
        }
        env.ctx.reset();
        drawStage(t); for (const me of cast) drawWhole(me, t); drawStageFront(t);
        painted?.(env.ctx.bounds);   // bodies and props, before the particles
        fx.draw(t);
        if (env.ctx.stack.length) throw new Error('A drawing left the canvas saved');
        if (await each?.()) return true;
      }
      return false;
    },
    done() { for (const me of cast) me.gen++; Math.random = realRandom; useClock(null); delete hooks.playWith; props.clear(); fx.clear(); cast.length = 0; },
  };
  return stage;
}
// Everything a move may have left crooked on a companion that's standing again.
export function crooked(me) {
  const p = me.pose, off = [];
  for (const k of ['rot', 'jump', 'bob', 'sink']) if (me[k]) off.push(`${k} ${me[k]}`);
  for (const [k, v] of [['armL', 'side'], ['armR', 'side'], ['legs', 'stand'], ['eyes', 'center'], ['armsFront', false]]) if (p[k] !== v) off.push(`${k} ${p[k]}`);
  if (p.stride) off.push('stride');
  if (me.target.view !== 'front' || me.target.leg !== me.shapes.normal.leg || me.target.bh !== me.shapes.normal.bh) off.push('shape');
  if (me.hurry) off.push('hurry');
  if (![me.x, me.y].every(Number.isFinite)) off.push('nowhere');
  return off;
}
