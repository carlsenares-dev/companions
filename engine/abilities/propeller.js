// Whirring down on a propeller, a little robot's way down (Beep): it rolls to the end of what it's
// on and looks over the edge; its antenna turns into a little propeller (its looks "prop1" and
// "prop2", the blades side-on and end-on: shown one after the other, they spin) that whirs up and
// lifts it off, and it floats gently down onto the spot below, swaying a little, little puffs of
// air under the blades. It bumps down on its wheel, the propeller slows and folds back into its
// antenna. A short drop is a hop down.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most,
// or jumps.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { setShape, pulse, pointOf, spotPoint, spotScale } from '../companion.js';
import { upInstead, walkOn, hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { showCharge } from './robotparts.js';

const SHORT = 20;                // a drop shorter than this (its pixels) is a hop down
const SINK = 38;                 // how fast it floats down, its pixels per second
const AIR = ['#FFFFFF', '#EAF4FA'];

// The propeller's blades, turning: a frame every `every` ms.
const whir = (me, every) => { me.pose.variant = Math.floor(clockNow() / every) % 2 ? 'prop2' : 'prop1'; };

// A puff of air blown down from the blades now and then.
function draft(me) {
  if (Math.random() > 0.25) return;
  const q = pointOf(me, [me.view === 'side' ? 4 : 5, 1]), s = me.s;
  fx.emit({ kind: 'square', x: q.x + rand(-3, 3) * s, y: q.y + s, vx: rand(-2, 2) * s, vy: rand(6, 10) * s, life: 320, size: 0.4,
    color: AIR[Math.floor(Math.random() * 2)], shrink: true, fade: 0.9 });
}

export default {
  label: 'Propeller',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const geo = from?.geom?.();
    if (geo && end.y - me.y < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    // To the end of its surface nearer the spot (where it already is, if the spot is under it).
    if (geo) {
      const W = me.shapes.normal.bw, dir = end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1);
      const edge = dir > 0 ? geo.x2 : geo.x1;
      if (!(await walkOn(from, edge - dir * (W / 2 - 2) * me.s, g))) return;
    }
    try {
      // A look over the edge, and out comes the propeller, whirring up.
      // (With nothing under it any more it is out at once, and there is no hop.)
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      if (geo) await wait(350, g);
      p.eyes = 'up';
      p.variant = 'prop1';
      fx.puff(me.x, (me.bbox ? me.bbox.t : me.y - 14 * me.s), me.s);
      if (geo) await animate(500, g, t => { whir(me, lerp(140, 50, t)); draft(me); me.jump = 2 * me.s * t; });
      // Off the edge and gently down onto the spot, swaying.
      p.eyes = 'down';
      const x0 = me.x, y0 = me.y - me.jump, s0 = me.s, s1 = spotScale(me, spot);
      me.jump = 0; me.y = y0;
      const ms = clamp((end.y - y0) / (SINK * s0), 0.9, 3.2) * 1000;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(clamp(t * 1.6, 0, 1)));
        me.y = lerp(y0, end.y, (t < 0.15 ? t * t / 0.3 : t - 0.075) / 0.925);   // easing into a steady sink
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.35) / 0.3, 0, 1)));
        me.rot = 0.07 * Math.sin(t * Math.PI * 3);
        whir(me, 50);
        draft(me);
      });
      // Bump: down on its wheel, and the propeller slows and folds away.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      pulse(me, 'squash');
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 300);
      p.eyes = 'center';
      await animate(500, g, t => whir(me, lerp(60, 200, t)));
      p.variant = null;
      fx.star(me.x + 2 * me.s, (me.bbox ? me.bbox.t : me.y - 14 * me.s), 380);
      showCharge(me);
      await wait(200, g);
    } finally {
      p.variant = null;
      me.rot = 0; me.jump = 0;
    }
  },
};
