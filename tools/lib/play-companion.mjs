// What every companion does all day, played in the real engine without a browser: it stands, looks
// around, turns both ways in sunglasses, walks right and left, and sleeps its own way. A
// pretend clock and the same chance every time, so the same design always gives the same drawing.
// Import it before the engine.
import { createHash } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { BoundsCanvas, BoundsContext } from './bounds-canvas.mjs';

// Everything painted on the screen's canvas, in its order: which color where. A canvas placed on it counts with what is on it
// then, whenever that was painted (a limb's picture is kept: engine/companion.js).
let painted = null, screen = null;
const on = new WeakMap();                                    // another canvas's context -> what was painted on it since it was emptied
const { reset } = BoundsContext.prototype;
BoundsContext.prototype.reset = function () { on.set(this, []); return reset.call(this); };
for (const name of ['fillRect', 'drawImage']) {
  const paint = BoundsContext.prototype[name];
  BoundsContext.prototype[name] = function (...args) {
    const what = [name, this.fillStyle, this.globalAlpha, ...this.matrix, ...args.map(v => (typeof v === 'number' ? v : on.get(v.getContext('2d')).join(' ')))].join();
    if (this !== screen) on.get(this).push(what); else painted?.update(what);
    return paint.apply(this, args);
  };
}
globalThis.document ??= { createElement: () => new BoundsCanvas() };
globalThis.window ??= { devicePixelRatio: 1 };

const { env, startRun, wait } = await import('../../engine/core.js');
const { useClock } = await import('../../engine/clock.js');
const { makeCompanion, drawCompanion, morph, setShape, snapShape, spotPoint, cast } = await import('../../engine/companion.js');
const { initWorld, discoverLedges, FLOOR } = await import('../../engine/world.js');
const { arrive, walkOn } = await import('../../engine/travel.js');
const { sleep } = await import('../../engine/acts.js');
const { props, drawStage, drawStageFront } = await import('../../engine/stage.js');
const { loadAbilities } = await import('../../engine/abilities.js');
const { lookFor, skinEffects, skinsFor } = await import('../../engine/skins.js');
const fx = await import('../../engine/particles.js');
export { skinsFor };

const S = 4, STEP = 40, MISSING = '#FF00FF';   // (the color of a letter the palette doesn't have)

// Plays a design that is ready to run. Throws what the engine throws, and when a letter has no color or
// it draws further out than a companion of its size can. Returns { picture, seen }: a fingerprint of all
// that was painted, and what it was seen doing.
export async function play(design, { skin = 'original' } = {}) {
  await loadAbilities({ [design.id]: design });
  let now = 100000, frames = [], timers = [];
  const { random } = Math, { now: date } = Date, seen = new Set();
  Math.random = randomFrom(seedOf('play'));
  Date.now = () => now;
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ cb, at: now + ms }) });
  Object.assign(env, { S, W: 1600, H: 800, MIN_S: 1, MAX_S: 8, unit: 1 });
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, surfaces: [], floor: { y: 700 }, occluders: [] }) });
  discoverLedges();
  props.clear(); fx.clear();
  painted = createHash('sha256');
  const canvas = new BoundsCanvas(), me = makeCompanion(design, S);
  env.ctx = screen = canvas.getContext('2d');
  me.look = lookFor(design, skin);
  arrive(me, { ledge: FLOOR, dx: 800 - FLOOR.geom().x1, rest: 'stand' });
  snapShape(me);
  cast.splice(0, cast.length, me);

  const draw = () => {
    env.ctx.reset();
    drawStage(now); drawCompanion(me, now); drawStageFront(now); fx.draw(now);
    for (const [c, r, tag] of me.rig.px) if (tag[0] === '@' && me.look.color(tag, c, r, now) === MISSING) throw new Error(`No color for ${tag}`);
    const { bw, bh, leg } = me.shapes.normal, wide = Math.max(...me.rig.px.map(q => Math.abs(q[0]))), high = -Math.min(...me.rig.px.map(q => q[1]));
    if (wide > bw / 2 + 12 || high > bh + leg + 12) throw new Error(`Drawn ${wide} wide and ${high} high`);   // (12: raised arms, a hat)
    seen.add(me.sleeping ? 'asleep' : me.moving || me.pose.legs === 'walk' ? `walks ${me.view} ${me.face}` : `stands ${me.view} ${me.face}`);
  };
  const g = startRun(me);
  const day = async () => {
    for (const eyes of ['left', 'right', 'closed', 'center']) { me.pose.eyes = eyes; await wait(80, g); }
    me.pose.glasses = true;
    for (const face of [1, -1]) { setShape(me, 'side', 'side', face); await wait(500, g); }
    me.pose.glasses = false;
    for (const shape of ['squash', 'stretch', 'lie', 'normal']) { setShape(me, shape); await wait(400, g); }
    for (const x of [860, 760]) await walkOn(FLOOR, x, g);
    let since = null;
    await sleep(g, () => now - (since ??= now) > 1500, { minMs: 0 });
  };
  let over = false, failed = null;
  draw();
  const run = day().catch(err => { failed = err; }).finally(() => { over = true; });
  try {
    for (let n = 0; !over; n++) {
      if (n > 3000) throw new Error('It never ends');
      now += STEP;
      const due = timers.filter(t => t.at <= now), batch = frames;
      timers = timers.filter(t => t.at > now); frames = [];
      for (const { cb } of due) cb();
      for (const cb of batch) cb(now);
      await setImmediate();
      morph(me, now);
      if (me.anchor && !me.moving) Object.assign(me, spotPoint(me, me.anchor));
      skinEffects(me, now);
      draw();
    }
    await run;
    if (failed) throw failed;
    return { picture: painted.digest('hex'), seen };
  } finally {
    me.gen++;
    for (const cb of frames) cb(now);
    await run;
    painted = null;
    Math.random = random; Date.now = date;
    useClock(null); props.clear(); fx.clear(); cast.length = 0;
  }
}
