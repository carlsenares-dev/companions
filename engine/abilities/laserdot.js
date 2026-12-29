// The red dot. It turns up on the ground out of nowhere, and nothing else matters: pupils huge, down
// low, rump wiggling, a pounce, and it's over there. Another pounce, and it's back over here. At
// last it has it, right under its paws! It lifts them, very carefully. Nothing. It looks left, it
// looks right, and then it sits down: it wasn't interested anyway.

import { clockNow } from '../clock.js';
import { env, wait, animate, tick, clamp, chance, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { strike, onFeet } from './catposes.js';
import { sitDown, standUp } from './sitdown.js';
import { leap } from './nekoleap.js';
import { stalk, bigEyes } from './bunnykick.js';

const RUN = 23;                  // how far off the dot goes, its pixels

// The dot on the ground, glowing: 3 wide with its corners off, wobbling as a hand would hold it.
function dotProp(me, x, y) {
  const d = { kind: 'redDot', owner: me, x, y, alpha: 0, drawFront(now) {
    const s = me.s, ctx = env.ctx, a = ctx.globalAlpha, w = Math.sin(now / 130) * 0.6 * s, X = Math.round(d.x + w), Y = Math.round(d.y - 1.5 * s);
    const box = (r, k, color) => { ctx.globalAlpha = a * d.alpha * k; ctx.fillStyle = color; ctx.fillRect(Math.round(X - r * s), Math.round(Y - r * s), Math.round(2 * r * s), Math.round(2 * r * s)); };
    box(2.5, 0.16, '#FF2D2D'); box(1.5, 0.45, '#FF2D2D'); box(1, 1, '#FF1F1F'); box(0.5, 1, '#FF7A6B');
    ctx.globalAlpha = a;
  } };
  props.add(d);
  return d;
}

export default {
  label: 'Hunts red dot',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    const lo = q.x1 + 9 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 9 * s;
    if (hi - lo < 14 * s) return;
    const reach = (x, dir) => clamp(x + dir * RUN * s, lo, hi);
    let dir = me.x - lo > hi - me.x ? -1 : 1;
    if (Math.abs(me.x - (lo + hi) / 2) < 6 * s && chance(0.5)) dir = -dir;
    const dot = dotProp(me, reach(me.x, dir), me.y);
    me.moving = true;
    try {
      await animate(200, g, t => { dot.alpha = t; });
      // Hm?
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(500, g);
      bigEyes(me);
      await wait(450, g);
      p.eyes = 'center';
      for (let k = 0; k < 3; k++) {
        const last = k === 2, at = dot.x, to = Math.sign(at - me.x) || dir;
        await stalk(g, to, k ? 620 : 950);
        onFeet(me, to);
        // It springs, and just before it lands the dot is gone the other way.
        const away = reach(at, -to), jump = leap(g, () => ({ x: at - to * 5 * s, y: base.geom()?.y ?? q.y }), { high: 8, speed: 85 });
        jump.catch(() => {});
        if (!last) {
          await wait(240, g);
          await animate(170, g, t => { dot.x = lerp(at, away, easeOut(t)); });
        }
        await jump;
        if (last) dot.alpha = 0;
        fx.burst(me.x + to * 5 * s, me.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 280);
        await wait(last ? 0 : 180, g);
      }
      // Got it! Down flat on it, tail going...
      const face = me.face;
      strike(me, 'hunt', face);
      for (const end = clockNow() + 900; clockNow() < end;) { await tick(g); p.tail = 0.35 * Math.sin(clockNow() / 70); }
      p.tail = 0;
      // ...and very carefully, a look underneath. Nothing.
      await animate(500, g, t => { me.rot = -face * 0.09 * easeOut(t); });
      await wait(700, g);
      bigEyes(me, false);
      await animate(200, g, t => { me.rot = -face * 0.09 * (1 - t); });
      me.rot = 0;
      onFeet(me, face);
      await wait(250, g);
      setShape(me, 'side', 'side', -face); await wait(600, g);
      setShape(me, 'side', 'side', face); await wait(500, g);
    } finally {
      me.moving = false; me.rot = 0; me.jump = 0; p.tail = 0;
      bigEyes(me, false);
      props.delete(dot);
      const at = base.geom();
      if (at && me.anchor) me.anchor = { ledge: base, dx: me.x - at.x1, rest: 'stand' };
    }
    // It wasn't interested anyway.
    if (await sitDown(g, me.face)) {
      p.eyes = 'closed';
      await wait(1300, g);
      p.eyes = 'center';
      await standUp(g);
    }
  },
};
