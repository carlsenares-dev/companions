// The hit before the swing (Lag): the pest comes close, and its faint copy, on time as always, leaps
// in and butts it. Off the pest goes, while Lag itself hasn't moved: it stands there in coarse
// squares, the loading ring over its head. Then it catches up, swings with all its might at
// nothing at all, and is proud of it.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { miteTo, killMite } from '../acts.js';
import { say } from '../speech.js';
import { stick, unstick, onTime, FAINT } from './lagparts.js';

const REACH = 8;                 // how far it lunges, its pixels
const DUST = ['#EDE7DF', '#D8CFC2'];

// How far into the lunge it is (0..1) at t of it: back a little, in with a jerk, and home again.
const lunge = t => (t < 0.3 ? -0.25 * (t / 0.3) : t < 0.5 ? lerp(-0.25, 1, (t - 0.3) / 0.2) : t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38);
const HITS = 0.5;                // ... and when it hits

export default {
  label: 'Early hit',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    if (mite.foe) mite.past = (REACH + 3) * s;   // leave room for the copy, too
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    await miteTo(g, mite, me.x + dir * 14 * s, 650);
    let ring = null, copy = null;
    try {
      // Its copy leaps in, on time.
      const x0 = me.x, t0 = clockNow(), MS = 420;
      const at = now => clamp((now - t0) / MS, 0, 1);
      copy = onTime(me, now => {
        const t = at(now);
        return t >= 1 ? null : { x: x0 + dir * REACH * s * lunge(t), y: me.y - Math.sin(Math.PI * t) * 1.5 * s, alpha: FAINT + 0.1, pose: { legs: 'walkB', stride: 0 } };
      });
      ring = stick(g);
      await wait(MS * HITS, g);
      mite.hit = 1;
      fx.star(mite.x - dir * 2 * s, mite.y - 4 * s, 420);
      fx.burst(mite.x - dir * 2 * s, mite.y - 3 * s, s, mite.colors.slice(0, 2).concat('#FFFFFF'), 8, 9, 0, 340);
      await wait(90, g);
      killMite(mite);
      // It hasn't noticed yet.
      await wait(900, g);
      await unstick(g, ring); ring = null;
      p.eyes = 'wide';
      await wait(140, g);
      p.eyes = 'center';
      // And now the swing, at nothing. (Only as far as there's something to stand on.)
      const geo = me.anchor && baseOf(me.anchor).geom(), room = geo ? Math.max(0, dir > 0 ? geo.x2 - x0 - 4 * s : x0 - geo.x1 - 4 * s) : 0;
      const far = Math.min(REACH * s, room);
      pulse(me, 'sideSquash');
      me.moving = true;
      p.variant = 'talk';
      await animate(460, g, t => {
        me.x = x0 + dir * far * lunge(t);
        me.jump = Math.sin(Math.PI * t) * 1.5 * s;
        p.legs = t < 0.7 ? 'walkB' : 'stand';
      });
      me.x = x0;
      fx.burst(x0 + dir * 6 * s, me.y - s, s, DUST, 5, 5, 0, 300);
    } finally {
      if (copy) props.delete(copy);
      if (ring) props.delete(ring);
      if (isCurrent(g)) { me.moving = false; me.jump = 0; Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' }); }
    }
    if (!mite.foe) {
      p.variant = 'talk';
      try { await say(g, 'Take that!', 800); } finally { if (isCurrent(g)) p.variant = null; }
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
