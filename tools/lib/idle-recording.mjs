// Run the real engine without a browser. Install the tiny canvas host before importing it.
import { BoundsCanvas } from './bounds-canvas.mjs';
import { seedOf, randomFrom } from '../../preview/gallery/random.js';
import { setImmediate } from 'node:timers/promises';

globalThis.document = { createElement(tag) {
  if (tag !== 'canvas') throw new Error(`Unexpected DOM access: ${tag}`);
  return new BoundsCanvas();
} };
globalThis.window = { devicePixelRatio: 1 };

const { env, startRun, Cancelled } = await import('../../engine/core.js');
const { useClock } = await import('../../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, spotPoint, marginOn, cast } = await import('../../engine/companion.js');
const { initWorld, discoverLedges } = await import('../../engine/world.js');
const { arrive } = await import('../../engine/travel.js');
const { props, drawStage, drawStageFront } = await import('../../engine/stage.js');
const { airSpot } = await import('../../engine/wander.js');
const fx = await import('../../engine/particles.js');
const { ability, loadAbilities } = await import('../../engine/abilities.js');
const { lookFor, skinEffects } = await import('../../engine/skins.js');
const { setMode } = await import('../../engine/modes.js');

export { ability, loadAbilities };

// The gallery's order: timers, one frame, drain the promise chains, morph, then draw.
// setImmediate drains arbitrarily deep promise chains without a raw animation timer.
export class RecordingClock {
  constructor(seed) { this.t = 100000; this.frames = []; this.timers = []; this.id = 0; Math.random = randomFrom(seed); }
  now = () => this.t;
  frame = cb => { this.frames.push(cb); };
  later = (cb, ms = 0) => { this.timers.push({ cb, at: this.t + ms, id: ++this.id }); return this.id; };
  async step(ms = 16) {
    this.t += ms;
    for (;;) {
      this.timers.sort((a,b) => a.at-b.at || a.id-b.id);
      if (!this.timers.length || this.timers[0].at > this.t) break;
      this.timers.shift().cb();
    }
    const frames = this.frames; this.frames = [];
    for (const cb of frames) cb(this.t);
    await setImmediate();
  }
}

// What comes only a while after somebody has come on screen is due at once (the hermit crab's looking for a house): a recording's `start`.
export function due(me) { me.movedAt = -Infinity; }

// Every body/prop counts, at every frame including the build-up and the jump's peak.
// Only engine/particles.js is excluded. We still draw it into a separate context: its cleanup
// and random-number consumption must happen exactly as they do in the live renderer.
// mode: the screen's (engine/modes.js). seen: asked on every frame with how long it has been going (ms) and the boxes of what is drawn, without and with only the particles.
// end: on which end of its surface it stands, as near to it as it may (-1 left, 1 right; else in the middle of it); the surface ends short of the middle of the
// screen then, so that end isn't the side with more screen). front: a window before its own,
// [left, top, right, bottom] in its pixels from its feet. narrow: on one
// only just long enough for it to stand on. air: it flies about, over the middle. kind: of its surface ('text' is a line of words). things: asked on every frame with a list of
// { prop, box }, each thing on the stage by itself, box measured from the end or the middle it stands at: left, top, right, bottom in its pixels.
// cut: after how long (ms) it is cut short, as when somebody picks its companion up. start: called just before it starts. ended: asked when it has come to its own end.
// left: asked after either, with what is still on the stage.
export async function recordIdle(design, id, { seed = 0, s = 4, skin = 'original', form = null, rest = 'stand', mode = null, seen = null, cut = Infinity, start = null, ended = null, left = null, end: edge = 0, narrow = false, front = null, air = false, kind = 'edge', things = null } = {}) {
  const realRandom = Math.random;
  const clock = new RecordingClock(seedOf(`${design.id}:${id}:${seed}`));
  useClock(clock);
  const realDateNow = Date.now;
  Date.now = () => new Date(2026, 0, 1, 10, 10).getTime() + clock.now();
  Object.assign(env, { S: s, W: 400*s, H: 240*s, MIN_S: 1, MAX_S: 8, READ_S: 0, unit: 1 });   // (at every scale the same drawing: words don't stay larger at a small one)
  const ground = 200*s;
  const least = narrow ? Math.ceil(marginOn(makeCompanion(design, s), {}, s)) : 0;
  const x1 = narrow ? 200*s - least : (edge < 0 ? 220 : 20)*s, x2 = narrow ? 200*s + least : (edge > 0 ? 180 : 380)*s;
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H },
    surfaces: [{ id: 'spot', ...(front && { ownerId: 'own' }), kind, x1, x2, y: ground }],
    floor: { y: ground + 30*s }, occluders: front ? [{ id: 'own', z: 1, l: x1, t: ground, r: x2, b: env.H },
      { id: 'front', z: 2, l: 200*s + front[0]*s, t: ground + front[1]*s, r: 200*s + front[2]*s, b: ground + front[3]*s }] : [] }) });
  const ledge = discoverLedges().find(l => l.id === 'spot');
  props.clear(); fx.clear();
  const me = makeCompanion(design, s);
  me.look = lookFor(design, skin); me.pose.form = form; me.idle = true;
  const line = ledge.geom(), margin = marginOn(me, line, s), origin = edge ? (edge < 0 ? line.x1 + margin : line.x2 - margin) : 200*s;
  arrive(me, air ? airSpot(me, origin, ground - 60*s) : { ledge, dx: origin - line.x1, rest }); snapShape(me);
  cast.splice(0, cast.length, me);
  setMode(mode, cast);
  start?.(me);
  const from = clock.now();
  const ctx = new BoundsCanvas().getContext('2d'), particles = new BoundsCanvas().getContext('2d');
  const alone = things && new BoundsCanvas().getContext('2d'), zero = edge < 0 ? line.x1 : edge > 0 ? line.x2 : origin;
  const bounds = [0, 0, 0]; // up, left, right, from the original spot's feet
  const draw = () => {
    ctx.reset(); env.ctx = ctx;
    drawStage(clock.now()); drawCompanion(me, clock.now()); drawStageFront(clock.now());
    const [l,t,r] = ctx.bounds;
    if (Number.isFinite(t)) {
      bounds[0] = Math.max(bounds[0], (ground-t)/s);
      bounds[1] = Math.max(bounds[1], (origin-l)/s);
      bounds[2] = Math.max(bounds[2], (r-origin)/s);
    }
    particles.reset(); env.ctx = particles; fx.draw(clock.now()); env.ctx = ctx;
    seen?.(clock.now() - from, [ctx.bounds, particles.bounds].map(([l, t, r]) => [(l - origin) / s, (ground - t) / s, (r - origin) / s]), me);
    things?.([...props].map(prop => {
      alone.reset(); env.ctx = alone;
      alone.globalAlpha = prop.alpha ?? 1; prop.draw?.(clock.now());
      alone.globalAlpha = prop.alpha ?? 1; prop.drawFront?.(clock.now());
      env.ctx = ctx;
      const [l, t, r, b] = alone.bounds;
      return { prop, box: [(l - zero) / s, (ground - t) / s, (r - zero) / s, (ground - b) / s] };
    }), me);
  };
  draw(); // Several abilities need the initial bbox/rig/hand positions.
  let done = false, failed;
  const g = startRun(me);
  const run = ability(id).idle(g).catch(e => { if (!(e instanceof Cancelled)) failed = e; }).finally(() => { done = true; });
  try {
    let end = Infinity;
    while (clock.now() < Math.min(end, from + cut)) {
      await clock.step();
      morph(me, clock.now());
      if (me.anchor && !me.moving) {
        const pt = spotPoint(me, me.anchor);
        if (pt) { me.x = pt.x; me.y = pt.y; }
      }
      skinEffects(me, clock.now());
      draw();
      if (failed) throw failed;
      if (done && end === Infinity) { end = clock.now() + 256; ended?.(me); }
      if (clock.now() > 180000) throw new Error(`${design.id}/${id} still running after 80 s`);
    }
  } finally {
    me.gen++; await clock.step(); await run;
    left?.(me, [...props]);
    Date.now = realDateNow;
    Math.random = realRandom;
    useClock(null); setMode(null);
    props.clear(); fx.clear();
  }
  return bounds;
}
