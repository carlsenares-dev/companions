// The kappa's way to somewhere far: down a river of his own, astride a big cucumber. Once he's there, he eats
// the boat.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp } from '../core.js';
import { spotPoint, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ride } from './waterway.js';
import { drawTurned } from './weapons.js';
import { onFours } from './bluedye.js';
import { dish, waterOf, cucumberPx, crumbs, CUKE_LONG } from './kappadish.js';

const SPEED = 30;                // his pixels a second
const BIG = 1.75;                // how much bigger than a cucumber his boat is

function boatProp(me) {
  const boat = { kind: 'cucumberboat', owner: me, x: me.x, y: me.y, rot: 0, dir: 1, size: 0, left: CUKE_LONG, drawFront(now) {
    if (boat.size < 0.1) return;
    let px = cucumberPx(0, boat.left);
    if (boat.dir < 0) px = px.map(([c, r, k]) => [-c, r, k]);
    const u = me.s * BIG * boat.size;
    env.ctx.save();
    drawTurned(px, boat.x, boat.y - 2.5 * u, u, boat.rot, null, now);
    env.ctx.restore();
  } };
  props.add(boat);
  return boat;
}

export default {
  label: 'Cucumber boat',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    const end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, UP = 6;          // (UP: how high he sits on it)
    let boat = null;
    const o = dish(me);
    try {
      onFours(me);
      boat = boatProp(me); boat.dir = dir;
      p.eyes = 'down';
      fx.puff(me.x, me.y - 2 * s, s);
      await animate(320, g, t => { boat.size = t; me.jump = (UP * t + 4 * 6 * t * (1 - t)) * s; });
      onFours(me, 'side', dir); p.legs = 'none';
      me.shape = { ...me.shape, leg: 0 }; me.target = { ...me.target, leg: 0 };
      p.variant = 'smile'; p.armR = 'forward';
      me.jump = UP * s;
      await wait(260, g);
      const ms = clamp(Math.hypot(end.x - me.x, end.y - me.y) / (SPEED * s), 1.5, 4) * 1000;
      let last = null;
      await ride(g, spot, waterOf(me), { ms, w: 5, on: (q, t) => {
        const now = clockNow(), a = last && Math.hypot(q.x - last.x, q.y - last.y) > 0.5 ? clamp(Math.atan2((q.y - last.y) * dir, Math.abs(q.x - last.x) + 0.01), -0.7, 0.7) : null;
        if (a !== null) boat.rot += (dir * a * Math.min(1, (1 - t) * 5) - boat.rot) * 0.2;
        last = q;
        const lift = s * (1 + Math.sin(now / 160));
        me.x = boat.x = q.x; me.y = boat.y = q.y + lift;
        me.rotAround = 'feet'; me.rot = boat.rot * 0.8;
        o.full = 0.66; o.tilt = clamp(-dir * boat.rot * 1.4 + 0.25 * Math.sin(now / 130), -1, 1);
      } });
      const pt = spotPoint(me, spot);
      if (pt) { me.x = pt.x; me.y = pt.y; }
      Object.assign(boat, { x: me.x, y: me.y, rot: 0 });
      me.rot = 0; o.full = 1; o.tilt = 0;
      // Down from it, and then: lunch.
      onFours(me); p.armR = 'side'; p.eyes = 'down';
      await animate(260, g, t => { me.jump = (UP * (1 - t) + 4 * 5 * t * (1 - t)) * s; });
      me.jump = 0;
      const u = s * BIG;
      while (boat.left > 0) {
        const far = boat.left;
        boat.left = Math.max(0, far - 5);
        p.variant = 'open'; pulse(me, 'squash');
        crumbs(me, boat.x + dir * ((far + boat.left) / 2 - (CUKE_LONG - 1) / 2) * u, boat.y - 3 * u, 6);
        await wait(170, g);
        p.variant = null;
        await wait(140, g);
      }
      props.delete(boat); boat = null;
      p.variant = 'smile'; p.eyes = 'closed';
      await wait(420, g);
    } finally {
      if (boat) props.delete(boat);
      o.end();
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { armR: 'side', variant: null });
      onFours(me);
    }
    await wait(120, g);
  },
};
