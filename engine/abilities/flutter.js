// Fluttering down, like a chicken off its perch, never falling fast: it hops off the end, then sinks
// slowly, flapping its wings, drifting across to the spot, and lands with a little squash. It's
// only a way down ("down": true): asked to go up, it takes the general way up it uses most, or
// jumps. Its design needs the wingbeat as variants: "flap" (wings out) and "flapUp" (wings up).

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { upInstead } from '../travel.js';
import * as fx from '../particles.js';
import { LOW, stepOff } from './stepoff.js';

const BEAT = [null, 'flap', 'flapUp', 'flap'];   // one wingbeat: down, out, up, out
const BEAT_MS = 55;                               // per frame of it
const SINK = 20;                                  // how fast it sinks, in its pixels per second (a parachute: 19)

export default {
  label: 'Flutters down',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    setShape(me, 'normal', 'front');
    const geo = !me.hurry && !g.duel && end.y - me.y >= LOW * me.s && from?.geom();
    if (geo) {                                      // off its end, not through it
      await stepOff(from, geo, end, g, { dip: 0 });
      end = spotPoint(me, spot);
      if (!end) return;
      if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);      // (the window was dragged down there, or the spot up)
    }
    p.eyes = end.x < me.x - 2 ? 'left' : end.x > me.x + 2 ? 'right' : 'center';
    // A little hop where it had nothing to step off, then down slowly: gravity until it reaches its sinking speed.
    let vy = geo ? 0 : -26 * me.s, last = clockNow();
    while (me.y < end.y) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), s = me.s;
      last = now;
      end = spotPoint(me, spot) || end;
      vy = Math.min(SINK * s, vy + 260 * s * dt);
      me.y = Math.min(end.y, me.y + vy * dt);
      // Drift across so it gets there as it lands.
      const left = Math.max(0.12, (end.y - me.y) / (SINK * s));
      me.x += Math.max(-40 * s * dt, Math.min(40 * s * dt, (end.x - me.x) * dt / left));
      p.variant = BEAT[Math.floor(now / BEAT_MS) % BEAT.length];
    }
    me.x = end.x; me.y = end.y; p.variant = null; p.eyes = 'center';
    pulse(me, 'squash');
    fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2', '#FFFFFF'], 6, 4, 0, 300);
    await wait(220, g);
  },
};
