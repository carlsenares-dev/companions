// Flying as a bat: in a puff of smoke it's the bat (if it was the vampire: shapeshift.js), it flaps
// up off its surface and flits along upright, turned toward where it's going, rising a little on
// every wingbeat, in an arc up over both ends of the trip with a little flutter on the way. It lands
// on its feet, or turns over up into a hang when that's where it's going (hang.js).
//
// The design draws the wingbeat as looks of its side view: "flyup", "fly" and "flydown" (the wings
// behind it, reaching past the drawing).

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { shift } from './shapeshift.js';
import { belowHang, turnUp } from './hang.js';

const WINGBEAT = ['flyup', 'fly', 'flydown', 'fly'];
const BEAT = 70;                  // ms per look of a wingbeat
const SPEED = 30;                 // its pixels per second
const DUST = ['#E9E2D8', '#D8CFC2'];

// Its wings, `now`: one look of the wingbeat (beat: ms per look), and how far it's lifted by it
// (up on the downstroke).
export const flap = (me, now, beat = BEAT) => { me.pose.variant = WINGBEAT[Math.floor(now / beat) % WINGBEAT.length]; };
export const flapBob = (me, now, beat = BEAT) => -Math.round(Math.sin(((now / beat + 1) / WINGBEAT.length) * 2 * Math.PI) * 0.7 * me.s);

// Touching down: wings out, then folded, a little squash and some dust; facing you again.
export async function touchDown(g) {
  const me = g.me;
  me.pose.variant = 'fly'; me.bob = 0;
  await wait(70, g);
  me.pose.variant = null;
  pulse(me, 'sideSquash');
  fx.burst(me.x, me.y, me.s, DUST, 5, 4, 0, 280);
  setShape(me, 'normal', 'front');
  await wait(180, g);
}

export default {
  label: 'Bat flight',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, hang = spot.rest === 'hang';
    const target = () => (hang ? belowHang(me, spot) : spotPoint(me, spot));
    let end = target();
    if (!end) return;
    await shift(g, null);
    let dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    flap(me, clockNow());
    await wait(110, g);
    fx.burst(me.x, me.y, me.s, DUST, 4, 4, 0, 260);
    const x0 = me.x, y0 = me.y, s = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
    const dur = clamp(dist / (SPEED * s), 0.8, 6) * (me.hurry ? 500 : 1000);
    const peak = Math.min(y0, end.y) - clamp(dist * 0.25, 4 * s, 18 * s);
    const t0 = clockNow();
    for (;;) {
      await tick(g);
      const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
      end = target() || end;
      // Up over the peak and down onto the spot, fluttering a little up and down on the way.
      const x = lerp(x0, end.x, k), c = 2 * peak - (y0 + end.y) / 2;
      const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y + Math.sin(t * 11 + 1.3) * 1.2 * s * Math.sin(Math.PI * t);
      if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
      me.x = x; me.y = y;
      me.s = Math.round(lerp(s, s1, k));                  // (bigger or smaller there: a line of text)
      flap(me, now); me.bob = flapBob(me, now);
      if (t >= 1) break;
    }
    if (!hang) { await touchDown(g); return; }
    // Up under it, facing you, it turns over and takes hold with its feet.
    me.bob = 0; me.pose.variant = null;
    setShape(me, 'normal', 'front');
    await wait(90, g);
    await turnUp(g, spot, dir);
  },
};
