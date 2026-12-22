// Pests get led too, only somewhere else (Hannah): she drops a blob of honey in the way, flits back
// behind it and calls, "This way!", and the pest comes along like everyone does and sticks fast in the
// middle of it. She struts up and pecks, tok, tok, tok.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { shove, onSurfaceOf, pinned } from './weapons.js';
import { chirp } from './flitahead.js';
import { puddleProp, drips, HONEY } from './honeycomb.js';
import { groundLift } from './roll.js';

const STAND = 21;                // how far from the puddle she calls (her pixels)
const CLOSE = 10;                // ...and how close she pecks
const BOW = 0.75;                // how far she bows for a peck (radians)

export default {
  label: 'Leads pests into honey',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    let puddle = null;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      // The honey goes between them (in a duel, under the other one's feet).
      const gap = Math.abs(mite.x - me.x), x = onSurfaceOf(mite, mite.foe ? mite.x : me.x + dir * clamp(gap * 0.5, 11 * s, 20 * s), 6 * s), at = pinned(mite, x);
      p.variant = 'call';
      const a = pointOf(me, me.design.body.side.mouths[0]), blob = { kind: 'honeyblob', owner: me, x: a.x, y: a.y, alpha: 1 };
      blob.drawFront = now => blit([[-1, -1, HONEY.Y], [0, -1, HONEY.H], [-1, 0, HONEY.y], [0, 0, HONEY.Y], [1, 0, HONEY.y], [0, 1, HONEY.y]], blob.x, blob.y, s, now, null);
      props.add(blob);
      await animate(380, g, t => { const q = at(); blob.x = lerp(a.x, q.x, t); blob.y = lerp(a.y, q.y - s, t) - 4 * 5 * s * t * (1 - t); });
      props.delete(blob);
      p.variant = null;
      puddle = puddleProp(me, at);
      drips({ x: at().x, y: at().y - 2 * s }, s, 4);
      await animate(200, g, t => { puddle.spread = easeOut(t); });
      if (!mite.foe) {
        // Back a little, and she calls it over.
        p.variant = 'flyup'; p.armR = 'none';
        await shove(g, x - dir * STAND * s, 300, easeOut, t => { me.jump = 4 * 4 * s * t * (1 - t); p.variant = t < 0.5 ? 'flydown' : 'flyup'; });
        me.jump = 0;
        Object.assign(p, { variant: 'call', armR: 'side' });
        chirp(me, 2);
        await animate(260, g, t => { p.tail = 0.5 * Math.sin(2 * Math.PI * t); });
        // It comes along, and doesn't get any further than the honey.
        await miteTo(g, mite, x, clamp(Math.abs(mite.x - x) / (0.02 * s), 500, 1100));
        p.variant = null; p.tail = 0;
      }
      if (mite.foe) mite.still = true;
      const x0 = mite.x, dx0 = mite.dx, t0 = clockNow();
      // Stuck: it pulls this way and that, threads of honey dripping off it.
      while (clockNow() - t0 < 620) {
        await tick(g);
        const pull = Math.round(Math.sin((clockNow() - t0) / 45)) * s * 0.6;
        if (mite.foe) mite.x = x0; else mite.dx = dx0 + pull;
        if (Math.random() < 0.1) drips({ x: mite.x, y: mite.y - 2 * s }, s, 1);
      }
      if (!mite.foe) mite.dx = dx0;
      // Up she struts, and pecks.
      p.legs = 'walk'; p.stride = 0;
      await shove(g, () => mite.x - dir * CLOSE * s, mite.foe ? 380 : 560, t => t, t => { p.stride = t * 7; if (mite.foe) mite.x = x0; });
      p.legs = 'stand'; p.stride = 0;
      me.rotAround = 'center';
      for (let k = 0; k < 3 && mite.alive !== false; k++) {
        const bow = (from, to, ms) => animate(ms, g, t => { const r = dir * lerp(from, to, t); me.rot = r; me.jump = groundLift(me, r) * s; if (mite.foe) mite.x = x0; });
        await bow(0, BOW, 75);
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 3 * s, s, ['#FFFFFF', HONEY.Y, mite.colors[0]], 6, 7, 30, 280);
        await wait(60, g);
        if (k === 2) killMite(mite); else mite.hit = 0;
        await bow(BOW, 0, 110);
        await wait(60, g);
      }
      me.rot = 0; me.jump = 0;
      pulse(me, 'side');
      await animate(420, g, t => { puddle.spread = 1 - t; p.tail = 0.4 * Math.sin(2 * Math.PI * t); });
    } finally {
      if (puddle) props.delete(puddle);
      Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
      Object.assign(p, { variant: null, armR: 'side', legs: 'stand', stride: 0, tail: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
