// Walking with a lamp full of wax (Lull): small steps, very level, and still it slops. The wax stays behind as
// it sets off, swings along with every step, and when it stops, all of it keeps going: its face runs up
// against the glass, looks surprised, and floats back.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { takeWax, giveBack } from './waxwork.js';

const SPEED = 15;                // its pixels a second
const PULL = 46, DRAG = 4.2;     // how the wax swings: back to the middle, and to rest

export default {
  label: 'Walks, its wax slopping',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose, s = me.s;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, len = Math.abs(toX - me.x), dir = Math.sign(toX - me.x);
    if (!dir) return true;
    const quick = (me.hurry ? 1.8 : 1) * (me.design.moves?.pace ?? 1);
    let d = 0, speed = 0, at = 0, swing = 0, last = clockNow();
    const q = takeWax(g, { ms: 200 });
    // One frame: the lamp at `to` its speed, the wax after it.
    const step = async to => {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), was = speed;
      last = now;
      speed += clamp(to - speed, -90 * dt, 60 * dt);
      d = Math.min(len, d + speed * s * dt);
      swing += (-(speed - was) / Math.max(dt, 0.001) * 0.9 - PULL * at - DRAG * swing) * dt;
      at = clamp(at + swing * dt, -3, 3);
      q.push = { x: dir * at + 0.6 * Math.sin(p.stride * 0.9), y: Math.abs(at) * 0.3 };
      geo = ledge.geom();
      if (!geo) return false;
      me.x = geo.x1 + from + dir * d; me.y = geo.y;
      p.stride += speed * dt / 1.6;
      me.bob = Math.floor(p.stride / 1.5) % 2 ? 0 : -Math.round(s * 0.5);
      return true;
    };
    try {
      setShape(me, 'side', 'side', dir);
      p.legs = 'walk'; p.stride = 0; p.eyes = 'center';
      while (len - d > 0.5) if (!await step(SPEED * quick)) return false;
      // It stops. The wax doesn't.
      p.legs = 'stand'; me.bob = 0; speed = 0;
      const hard = len > 14 * s && !me.hurry;
      swing += hard ? 21 : 8;
      if (hard) { p.eyes = 'wide'; q.mouth = 'oh'; }
      for (const end = clockNow() + (hard ? 900 : 200); clockNow() < end;) {
        if (!await step(0)) return false;
        if (swing < 0 && at < 1) { p.eyes = 'center'; q.mouth = 'smile'; }
      }
    } finally {
      giveBack(q);
      if (isCurrent(g)) { me.bob = 0; Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' }); }
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(110, g); }
    return true;
  },
};
