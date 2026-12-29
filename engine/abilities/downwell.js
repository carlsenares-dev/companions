// His way of going far: down the rabbit hole. He is looking at his watch, so he doesn't see it, and stands on nothing for a moment. Over there
// the well opens, and he comes down in it under his umbrella, very slowly, past shelves with books and marmalade, until he lands on a heap of
// dry leaves.

import { wait, animate, lerp, easeInOut, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { baseOf, goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { hurried } from './souls.js';
import { holeProp, holeTo, dropsIn, wellProp, wellTo, roomFor, leavesUp, composed } from './lateparts.js';

const DEEP = 92;                 // how far he falls past the walls (his pixels), and in how long (ms)
const LONG = 3300;

// down(t): how far through the well somebody is at t (0 to 1), as a part of its height: in quickly, then hardly any further, and out.
export const drifts = t => (t < 0.18 ? lerp(-0.35, 0.44, 1 - (1 - t / 0.18) ** 2) : t < 0.86 ? 0.44 + 0.05 * Math.sin((t - 0.18) * 9) : lerp(0.44 + 0.05 * Math.sin(0.68 * 9), 1, easeInOut((t - 0.86) / 0.14)));

export default {
  label: 'Down, down, down',
  size: 'medium',
  async travel(spot, g0, start) {
    const g = hurried(g0), me = g.me, p = me.pose, out = [], put = o => { out.push(o); return o; };
    if (!spotPoint(me, spot)) return;
    const from = placeOn(start, me.x, me.y);
    try {
      setShape(me, 'normal', 'front');
      await settingOff(g, start, from, async g => {
        Object.assign(p, { eyes: 'right', armR: 0.7 });
        await wait(380, g);
        const hole = put(holeProp(me, from));
        fx.burst(from().x, from().y - me.s, me.s, ['#84583A', '#6B452B'], 6, 8, 40, 320);
        await holeTo(g, hole, 1, 200);
        p.armR = 'side';
        await dropsIn(g);
        me.alpha = 0;
        await holeTo(g, hole, 0, 220);
        props.delete(hole);
      });
      Object.assign(me, { sink: 0, jump: 0 });
      Object.assign(p, { armL: 'side', variant: null, legs: 'stand' });
      let end = null;
      // (Out of sight for a while: every frame he asks whether it is still there.)
      const see = () => { const q = goalOrShow(me, spot); if (q) { end = q; Object.assign(me, { x: q.x, y: q.y, s: spotScale(me, spot) }); } return end; };
      if (!see()) return;
      const high = roomFor(me, end, baseOf(spot));
      if (high) {
        const well = put(wellProp(me, () => end, high)), fall = { who: me, c: 1, r: -20, rot: 0, brolly: true, pose: { eyes: 'right', armL: 'hold' } };
        await animate(260, g, t => { see(); well.open = 1 - (1 - t) ** 2; });
        well.falling.push(fall);
        await animate(LONG, g, t => {
          see();
          well.run = DEEP * t; fall.r = drifts(t) * high - (t > 0.86 ? 8 * (t - 0.86) / 0.14 : 0); fall.c = 1 + 1.2 * Math.sin(t * 8);
          fall.rot = 0.09 * Math.sin(t * 11);
          fall.pose.eyes = t < 0.3 ? 'right' : t < 0.45 ? 'left' : t < 0.6 ? 'center' : t < 0.8 ? 'right' : 'down';
          well.heap = Math.min(1, Math.max(0, (t - 0.8) / 0.15));
        });
        well.falling.length = 0;
        me.alpha = 1; pulse(me, 'squash');
        leavesUp(me, me.x, me.y);
        wellTo(g, well, 0, 240).then(() => props.delete(well), () => {});
      } else {                                                   // (no room for a well there: out of a hole, then)
        const hole = put(holeProp(me, () => end));
        Object.assign(me, { alpha: 1, sink: 1 });
        const there = onSpot(g, spot);
        await holeTo(there, hole, 1, 220);
        p.variant = 'gasp';
        await animate(300, there, t => { me.sink = 1 - t; me.jump = 16 * me.s * t * (1 - t); });
        Object.assign(me, { sink: 0, jump: 0 });
        holeTo(g, hole, 0, 220).then(() => props.delete(hole), () => {});
      }
      const there = onSpot(g, spot);
      p.eyes = 'closed'; await wait(260, there);
      // And what time is it now?
      Object.assign(p, { variant: null, eyes: 'right', armR: 0.7 }); await wait(420, there);
      p.eyes = 'wide'; pulse(me, 'stretch'); await wait(300, there);
    } finally {
      for (const o of out) props.delete(o);
      Object.assign(me, { alpha: 1, sink: 0 });
      if (isCurrent(g)) composed(me);
    }
  },
};
