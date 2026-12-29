// Coming down under its cap (Giga): at the edge of what it's on, its cap pops off its back end (it
// drops onto its back end, a little shorter) and up over its head, where it opens out like a tiny
// parachute on two thin strings. Off it steps and floats down, swaying gently from side to side,
// and lands softly; the cap drops down past it and clicks back onto its back end.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most, or
// jumps. Let go up in the air, it opens its cap where it is.

import { animate, lerp, clamp, wait, easeInOut, easeOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { upInstead, walkOn, hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { capProp, capArc, click } from './usbparts.js';
import { props } from '../stage.js';

const SHORT = 16;                // a drop shorter than this (its pixels) is a hop down
const SINK = 19;                 // how fast it sinks under its cap, its pixels a second
const SWAY = 4;                  // how far it sways to each side, its pixels
const ABOVE = 22;                // how far above its feet the cap rides, its pixels (over its plug)

// Its cap on top of the stick's back end, open end up (where it sits on it).
const backEnd = me => ({ x: me.x, y: me.y - 3 * me.s });

export default {
  label: 'Cap parachute',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * s) return upInstead(spot, g, from);
    const geo = from?.geom?.();
    if (geo && end.y - me.y < SHORT * s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    me.jump = Math.max(0, me.jump);
    setShape(me, 'normal', 'front');
    // To the end of what it's on nearer the spot.
    const dir = geo && (end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1));
    const edge = geo && (dir > 0 ? geo.x2 : geo.x1);
    if (geo) {
      if (!(await walkOn(from, edge - dir * 4 * s, g))) return;
      setShape(me, 'normal', 'front');
    }
    const cap = capProp(me);
    try {
      // Pop: off its back end and up over its head, open end down.
      p.eyes = 'up';
      Object.assign(cap, { ...backEnd(me), up: false });
      p.variant = 'nocap';
      pulse(me, 'squash');
      click(me, me.x, me.y - s);
      await capArc(g, cap, { x: me.x, y: me.y - ABOVE * s }, 380, 4 * s, true);
      cap.strings = true;
      await wait(200, g);
      // Off it steps, and down it floats, swaying.
      p.eyes = 'down';
      if (geo) {
        const xa = me.x, ya = me.y;
        await animate(260, g, t => { me.x = lerp(xa, edge + dir * 7 * s, t); me.y = ya + 2 * s * t * t; cap.x = me.x; cap.y = me.y - ABOVE * s; });
      }
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot);
      end = spotPoint(me, spot) || end;
      const dur = clamp((end.y - y0) / (SINK * s0), 0.9, 8) * 1000, sways = Math.max(1, Math.round(dur / 1600));
      me.rotAround = 'top';
      await animate(dur, g, t => {
        end = spotPoint(me, spot) || end;
        const fade = 1 - easeOut(t), a = 2 * Math.PI * sways * t;
        me.x = lerp(x0, end.x, easeInOut(t)) + Math.sin(a) * SWAY * s0 * fade;
        me.y = lerp(y0, end.y, t * t * 0.15 + t * 0.85);
        me.rot = -Math.cos(a) * 0.06 * fade;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.6) / 0.3, 0, 1)));
        cap.x = me.x + Math.sin(a) * s0 * fade; cap.y = me.y - ABOVE * me.s;
      });
      me.rot = 0; me.rotAround = 'feet';
      me.x = end.x; me.y = end.y;
      pulse(me, 'squash');
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 5, 4, 0, 280);
      // The cap drops down past it and clicks back onto its back end.
      cap.strings = false;
      p.eyes = 'center';
      await wait(160, g);
      cap.front = true;
      await capArc(g, cap, backEnd(me), 300, 3 * me.s, true);
      cap.shown = false;
      p.variant = null;
      click(me, me.x, me.y - me.s);
      pulse(me, 'stretch');
      await wait(200, g);
    } finally {
      props.delete(cap);
      me.rot = 0; me.rotAround = 'feet';
      p.variant = null; p.eyes = 'center';
    }
  },
};
