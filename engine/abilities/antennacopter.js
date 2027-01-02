// Flying on its antennae, the Android robot's way to get somewhere far: it turns the way it's going,
// its antennae start to spin over its head, faster and faster, until they're a whirring rotor that
// lifts it off with a puff of dust. It flies up over both ends of the trip, leaning a little into
// it, bobbing, and comes down softly; the rotor slows and its antennae are antennae again.
//
// Its design draws the look "bald" (no antennae, front and side): the rotor is drawn in their place.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, chance, easeInOut, easeOut, tick, wait, animate } from '../core.js';
import { spotPoint, setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const SPEED = 34;                 // its pixels per second
const REACH = 6;                  // each blade, out from the middle (its pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];

// The rotor over its head: a mast and two blades whirling round (seen from the side, a blade that
// swings round looks shorter and longer), in its antennae's color; `spin` is turns per second.
export function rotorProp(me, raised = false) {
  const r = { kind: 'rotor', owner: me, spin: 0, turn: 0, last: clockNow(), drawFront(now) {
    const dt = Math.min(0.05, (now - r.last) / 1000); r.last = now;
    r.turn += r.spin * dt;
    const s = me.s, ctx = env.ctx, hub = pointOf(me, [me.view === 'side' ? 4.5 : 5, 1]);
    const color = me.look.color('@A', 0, 0, now), blur = me.look.color('@+A', 0, 0, now);
    const top = raised ? me.y + me.rig.hatTop * s : hub.y;
    const y = raised ? Math.min(hub.y, top - s) : hub.y;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(hub.x - s / 2), Math.round(y), s, raised && me.rig.hatTop < me.rig.top ? s : Math.round(hub.y - y) + s);          // the mast
    for (const k of [0, 0.5]) {                                                // two blades, half a turn apart
      const c = Math.cos(2 * Math.PI * (r.turn + k)), len = Math.max(1, Math.round(Math.abs(c) * REACH));
      const x = Math.round(c >= 0 ? hub.x : hub.x - len * s);
      ctx.fillStyle = r.spin > 3 && k ? blur : color;
      ctx.fillRect(x, Math.round(y - s), len * s, s);
      if (raised) {
        ctx.fillStyle = me.look.color('@~A', 0, 0, now);
        ctx.fillRect(x, Math.round(y), len * s, s);
      }
    }
  } };
  props.add(r);
  return r;
}

export default {
  label: 'Antenna flight',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || 1;
    setShape(me, 'side', 'side', dir);
    p.eyes = 'up';
    await wait(200, g);
    p.variant = 'bald';
    const rotor = rotorProp(me);
    try {
      // The antennae spin up into a rotor.
      await animate(650, g, t => {
        rotor.spin = 1 + 9 * t * t;
        if (t > 0.6 && chance(0.3)) fx.emit({ kind: 'square', x: me.x + rand(-8, 8) * s, y: me.y - s, vx: rand(-10, 10) * s, vy: -rand(0, 4) * s, life: 300, size: 0.6, color: pick(DUST), fade: 0.8 });
      });
      fx.burst(me.x, me.y, s, DUST, 8, 7, 0, 340);
      p.eyes = dir > 0 ? 'right' : 'left';
      // Up, over, and down.
      const dist = Math.hypot(end.x - x0, end.y - y0), dur = clamp(dist / (SPEED * s), 1.2, 4.5) * 1000;
      const peak = Math.min(y0, end.y) - clamp(dist * 0.2, 8 * s, 18 * s);
      me.rotAround = 'center';
      const t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(t));
        me.y = t < 0.5 ? lerp(y0, peak, easeOut(t / 0.5)) : lerp(peak, end.y, easeInOut((t - 0.5) / 0.5));
        me.rot = dir * 0.08 * Math.sin(Math.PI * t);                  // leaning into it
        me.bob = Math.round(Math.sin(now / 130) * 0.6 * s);
        if (t >= 1) break;
      }
      me.rot = 0; me.bob = 0; me.rotAround = 'feet';
      pulse(me, 'sideSquash');
      fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 320);
      // The rotor slows, and they're antennae again.
      await animate(450, g, t => { rotor.spin = 10 * (1 - t); });
    } finally {
      props.delete(rotor);
      p.variant = null;
      me.rot = 0; me.bob = 0; me.rotAround = 'feet';
    }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
