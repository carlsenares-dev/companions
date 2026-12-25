// Barking a pest away (the dog): down in front with a growl, then "Woof!", and again, and with every
// bark a ring of sound rolls over to the pest and shoves it back a step. The last one is the big one:
// all four paws leave the ground and it blows the pest clean away. Very pleased with itself, it wags.
//
// A bark carries (range: 'far'): in a duel it keeps its distance.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { standHere, miteTo } from '../acts.js';
import { say } from '../speech.js';
import { strike, onFeet } from './catposes.js';
import { knockFlying } from './knockback.js';

const FLY = 260;                 // ms a bark takes to reach the pest
const SOUND = ['#FFFFFF', '#FFD98A', '#F2A33C'];

// A bark on its way: arcs growing as they go, from the mouth to the pest.
function barkProp(me, mite, dir, big, fly) {
  const from = pointOf(me, me.design.body.side.mouths[0]), t0 = clockNow();
  const b = { kind: 'bark', owner: me, drawFront(now) {
    const t = (now - t0) / fly, s = me.s, ctx = env.ctx, a = ctx.globalAlpha;
    if (t > 1.35) { props.delete(b); return; }
    for (let i = 0; i < 3; i++) {
      const k = clamp(t - i * 0.14, 0, 1);
      if (k <= 0 || t - i * 0.14 > 1.05) continue;
      const x = lerp(from.x + dir * 2 * s, mite.x, k), y = lerp(from.y, mite.y - 3 * s, k), r = lerp(1.5, big ? 7 : 4.5, k);
      ctx.globalAlpha = a * (1 - k * 0.5);
      ctx.fillStyle = SOUND[i];
      for (let j = -Math.round(r); j <= Math.round(r); j++) {
        const bow = Math.round(Math.sqrt(Math.max(0, r * r - j * j)) * 0.6);   // (bulging forward)
        ctx.fillRect(Math.round(x + dir * bow * s - s / 2), Math.round(y + j * s - s / 2), s, s);
      }
    }
    ctx.globalAlpha = a;
  } };
  props.add(b);
}

// One bark: the mouth goes open with a jerk and a little hop.
async function woof(g, mite, dir, big) {
  const me = g.me, p = me.pose, s = me.s;
  p.variant = 'bark';
  barkProp(me, mite, dir, big, FLY * (g.tempo ?? 1));
  await animate(big ? 300 : 200, g, t => { me.jump = (big ? 4 : 1.6) * s * Math.sin(Math.PI * t); me.rot = -dir * (big ? 0.12 : 0.06) * Math.sin(Math.PI * t); });
  me.jump = 0; me.rot = 0; p.variant = null;
  if (!big) await wait(Math.max(0, FLY - 200), g);
}

export default {
  label: 'Loud bark',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    standHere(me);
    try {
      // Grrr.
      strike(me, 'bow', dir);
      await animate(650, g, t => { me.rot = 0.025 * Math.sin(t * 70); p.tail = 0.1; });
      me.rot = 0; p.tail = 0;
      onFeet(me, dir);
      await wait(120, g);
      for (let k = 0; k < 2 && mite.alive && !mite.missed; k++) {
        await woof(g, mite, dir, false);
        // Back it goes, a step.
        mite.hit = 1;
        const q = mite.ledge?.geom();
        if (q && !mite.foe) await miteTo(g, mite, clamp(mite.x + dir * 4 * s, q.x1 + 3 * s, q.x2 - 3 * s), 170);
        else await wait(duel ? 60 : 170, g);
        mite.hit = 0;
        await wait(duel ? 40 : 140, g);
      }
      // The big one. (In a duel it wags while the other is still in the air. If that one got out of the way of a bark, this comes at once
      // and does no more.)
      const words = say(g, 'WOOF!', duel ? 560 : 700);
      words.catch(() => {});
      await woof(g, mite, dir, true);
      const flight = mite.alive && !mite.missed && knockFlying(g, mite, dir, { far: 24, high: 14, ...(duel && { ms: 640, turns: 1 }) });
      if (!duel) { await flight; await words; }
      if (!mite.missed) await animate(duel ? 580 : 700, g, t => { p.tail = 0.5 * Math.sin(t * 40); });
      if (duel) { await flight; await words; }
    } finally { me.rot = 0; me.jump = 0; p.tail = 0; p.variant = null; }
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 200, g);
  },
};
