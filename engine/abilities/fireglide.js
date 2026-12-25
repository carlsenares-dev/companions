// Gliding down on burning wings, the phoenix's way down when it falls, is dropped or goes down
// somewhere far: a beat of its wings off the edge, then it sails down in a long slant on wings held
// out ("fly"), rocking gently, embers streaming off them, and levels out at the bottom; a flare of
// its wings and it lands in a ring of sparks. It's only a way down ("down": true); asked to go up,
// it flies (firewings.js).

import { clockNow } from '../clock.js';
import { clamp, lerp, tick } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { fireOf } from './fire.js';
import firewings, { embers, takeOff, touchDown } from './firewings.js';

const SPEED = 30;               // how fast it glides along its slant, its pixels per second

export default {
  label: 'Glides down on burning wings',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return firewings.travel(spot, g, from);
    let dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      await takeOff(g, dir, fire);
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot);
      const dur = clamp(Math.hypot(end.x - x0, end.y - y0) / (SPEED * s0), 0.9, 5) * (me.hurry ? 500 : 1000);
      const t0 = clockNow();
      me.rotAround = 'center';
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        // A little lift off the edge first, then down steeply and leveling out (the drop eases off
        // toward the end), drifting across evenly.
        const x = lerp(x0, end.x, t), drop = 1 - (1 - t) ** 2, lift = Math.sin(Math.PI * Math.min(1, t / 0.3)) * 3 * s0 * (1 - t);
        if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
        me.x = x; me.y = lerp(y0, end.y, drop) - lift;
        me.s = Math.round(lerp(s0, s1, t));
        p.variant = t < 0.12 ? 'flydown' : 'fly';
        me.bob = Math.round(Math.sin(now / 260) * 0.6 * s0);              // rocking on the air
        me.rot = dir * 0.07 * Math.sin(now / 420);
        if (Math.random() < 0.5) embers(me, fire, dir);
        if (t >= 1) break;
      }
      me.x = end.x; me.y = end.y; me.rot = 0;
      await touchDown(g, fire);
    } finally {
      Object.assign(p, { variant: null, legs: 'stand' });
      Object.assign(me, { bob: 0, rot: 0, rotAround: 'feet' });
    }
  },
};
