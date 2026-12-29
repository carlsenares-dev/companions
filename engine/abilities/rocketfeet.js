// Rocket feet, a little robot's way to somewhere far (Beep): it crouches, its wheel folds away and
// two little rocket feet come out under it (its look "rocket", front and side). They sputter and
// light with a puff of smoke, and up it goes on two jets of flame, turned a little toward where
// it's going and upright, leaning into it on the way; it arcs over and comes down slowly on its
// jets onto the spot, where they go out, the wheel comes back and it rocks to a stop. Up, down or
// across. ("jets" in its body and side view: where the flames come out of its feet.)

import { wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { setShape, pulse, pointOf, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { showCharge } from './robotparts.js';

const FLAME = ['#FFF3B0', '#FFD25A', '#FF9B3D', '#F0592E'];
const SPEED = 85;                // its pixels per second, on the way
const LEAN = 0.14;               // how far it leans into the way it flies (radians)

// Flames out of its jets: n bits of fire from each, shooting down.
function flames(me, n, power = 1) {
  const body = me.design.body, s = me.s, jets = (me.view === 'side' ? body.side?.jets : body.jets) || [];
  for (const at of jets) {
    const q = pointOf(me, at);
    for (let k = 0; k < n; k++) {
      fx.emit({ kind: 'square', x: q.x + rand(-0.5, 0.5) * s, y: q.y, vx: rand(-1.5, 1.5) * s, vy: rand(18, 32) * power * s,
        life: rand(120, 230) * power, size: rand(0.5, 0.9), color: pick(FLAME), shrink: true, fade: 0.9 });
    }
  }
}

// Smoke billowing out from under it.
function smoke(me, n) {
  for (let k = 0; k < n; k++) fx.puff(me.x + rand(-4, 4) * me.s, me.y - rand(0, 2) * me.s, me.s);
}

export default {
  label: 'Rocket feet',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - x0) || me.face || 1;
    const across = Math.abs(end.x - x0) > 12 * s0;
    try {
      // A crouch, and out come the rocket feet; they sputter, and light.
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      pulse(me, 'squash');
      await wait(160, g);
      p.variant = 'rocket';
      smoke(me, 1);
      await animate(380, g, t => { if (Math.random() < 0.3 + 0.7 * t) flames(me, 1, 0.5 + 0.5 * t); });
      smoke(me, 3);
      // Up it goes, over and down onto the spot, turned a little toward it and leaning into it.
      if (across) setShape(me, 'side', 'side', dir);
      p.eyes = across ? 'center' : end.y < y0 ? 'up' : 'down';
      const dist = Math.hypot(end.x - x0, end.y - y0), rise = clamp(dist * 0.2, 12 * s0, 50 * s0);
      const ms = clamp(dist / (SPEED * s0), 0.9, 2.4) * 1000;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), cy = 2 * (Math.min(y0, end.y) - rise) - (y0 + end.y) / 2;
        me.x = lerp(x0, end.x, k);
        me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * cy + k * k * end.y;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.35) / 0.3, 0, 1)));
        me.rot = across ? dir * LEAN * Math.sin(Math.PI * t) : 0;
        flames(me, 2, t > 0.8 ? 0.6 : 1);
      });
      // Touchdown: the flames go out, the wheel comes back, and it rocks to a stop.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      p.variant = null;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      pulse(me, 'squash');
      smoke(me, 2);
      showCharge(me);
      await animate(450, g, t => { me.rot = 0.08 * dir * Math.cos(t * Math.PI * 2) * (1 - t); });
    } finally {
      p.variant = null;
      me.rot = 0;
    }
  },
};
