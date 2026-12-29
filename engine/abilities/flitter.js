// Fluttering down as a bat, its way down when it falls, is dropped or lets go of something: in a
// puff of smoke it's the bat (if it was the vampire: shapeshift.js), and it sinks slowly on quick
// wingbeats, turned toward the spot and drifting over to it, and lands on its feet. It's only a
// way down ("down": true); asked to go up, it flies (batflight.js).

import { clockNow } from '../clock.js';
import { clamp, lerp, tick } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { shift } from './shapeshift.js';
import batflight, { flap, flapBob, touchDown } from './batflight.js';

const SINK = 22;                  // how fast it sinks, its pixels per second (a parachute: 19)
const BEAT = 55;                  // its wings beat quicker than in flight

export default {
  label: 'Flutters down',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return batflight.travel(spot, g, from);
    await shift(g, null);
    let dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    const y0 = me.y, s0 = me.s, s1 = spotScale(me, spot);
    let vy = -12 * me.s, last = clockNow();
    while (me.y < end.y) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), s = me.s;
      last = now;
      end = spotPoint(me, spot) || end;
      vy = Math.min(SINK * s, vy + 200 * s * dt);
      me.y = Math.min(end.y, me.y + vy * dt);
      me.s = Math.round(lerp(s0, s1, clamp((me.y - y0) / Math.max(1, end.y - y0), 0, 1)));   // (a line of text: smaller there)
      // It drifts across so it gets there as it lands.
      const left = Math.max(0.12, (end.y - me.y) / (SINK * s)), step = Math.max(-40 * s * dt, Math.min(40 * s * dt, (end.x - me.x) * dt / left));
      me.x += step;
      if (Math.abs(step) > 0.2 && Math.sign(step) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
      flap(me, now, BEAT); me.bob = flapBob(me, now, BEAT);
    }
    me.x = end.x; me.y = end.y;
    await touchDown(g);
  },
};
