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
const { makeCompanion, drawCompanion, morph, snapShape, spotPoint, cast } = await import('../../engine/companion.js');
const { initWorld, discoverLedges } = await import('../../engine/world.js');
const { arrive } = await import('../../engine/travel.js');
const { props, drawStage, drawStageFront } = await import('../../engine/stage.js');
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

// Every body/prop counts, at every frame including the build-up and the jump's peak.
// Only engine/particles.js is excluded. We still draw it into a separate context: its cleanup
// and random-number consumption must happen exactly as they do in the live renderer.
// mode: the screen's (engine/modes.js). seen: asked on every frame with how long it has been going (ms) and the boxes of what is drawn, without and with only the particles.
// cut: after how long (ms) it is cut short, as when somebody picks its companion up. left: asked at the end, with what is still on the stage.
export async function recordIdle(design, id, { seed = 0, s = 4, skin = 'original', form = null, rest = 'stand', mode = null, seen = null, cut = Infinity, left = null } = {}) {
  const realRandom = Math.random;
  const clock = new RecordingClock(seedOf(`${design.id}:${id}:${seed}`));
  useClock(clock);
  const realDateNow = Date.now;
  Date.now = () => new Date(2026, 0, 1, 10, 10).getTime() + clock.now();
  Object.assign(env, { S: s, W: 400*s, H: 240*s, MIN_S: 1, MAX_S: 8, READ_S: 0, unit: 1 });   // (at every scale the same drawing: words don't stay larger at a small one)
  const ground = 200*s, origin = 200*s;
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H },
    surfaces: [{ id: 'spot', kind: 'edge', x1: 20*s, x2: 380*s, y: ground }],
    floor: { y: ground + 30*s }, occluders: [] }) });
  const ledge = discoverLedges().find(l => l.id === 'spot');
  props.clear(); fx.clear();
  const me = makeCompanion(design, s);
  me.look = lookFor(design, skin); me.pose.form = form; me.idle = true;
  arrive(me, { ledge, dx: origin-ledge.geom().x1, rest }); snapShape(me);
  cast.splice(0, cast.length, me);
  setMode(mode, cast);
  const from = clock.now();
  const ctx = new BoundsCanvas().getContext('2d'), particles = new BoundsCanvas().getContext('2d');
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
      if (done && end === Infinity) end = clock.now() + 256;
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
