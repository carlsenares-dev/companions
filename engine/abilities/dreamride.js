// Riding a dream (the Baku): the good ones it doesn't eat. It puffs one out of its trunk, a soft
// flat cloud, lies down on it and drifts to where it's going in a long slow arc, stars falling
// behind. There it gets off and tucks the cloud away again, up its trunk.

import { env, wait, animate, chance, clamp, lerp, rand, pick, easeInOut, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, spotScale, setShape, snapShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { dreamProp, suckUp, trunkTip, BED_OF_CLOUD } from './dreamparts.js';

const SPEED = 34;                // its pixels a second
const SEAT = 7;                  // how high it lies over the ground, so the cloud under it just touches it
const DEEP = 2;                  // how far below it the cloud's middle is
const STARS = ['#FFF3A6', '#F6CF52', '#F6CF52', '#8FC4FF', '#F79BBE'];

export default {
  label: 'Dream ride',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.abs(end.x - me.x) > 2 * s ? Math.sign(end.x - me.x) : me.face, s1 = spotScale(me, spot);
    const at = { x: me.x, y: me.y - 4 * s };
    let cloud = null;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(240, g);
      // Out of the trunk it comes, and in under it.
      p.variant = 'inhale';
      await wait(160, g);
      const tip = trunkTip(me);
      cloud = dreamProp(me, { at: () => at, mood: 'soft', size: 0.75, front: false, puffs: BED_OF_CLOUD });
      await animate(520, g, t => {
        cloud.k = t;
        at.x = lerp(tip.x + dir * 3 * s, me.x, easeInOut(t)); at.y = lerp(tip.y, me.y - (SEAT - DEEP) * s, easeInOut(t));
        me.jump = SEAT * s * easeOut(clamp(t * 1.8 - 0.8, 0, 1));
      });
      // It lies down on it, chin on the edge.
      const art = me.design.body.side?.variants?.doze?.art;
      if (art) {
        Object.assign(p, { variant: 'doze', legs: 'none' });
        me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir };
        snapShape(me);
      } else p.variant = null;
      p.eyes = 'closed';
      await wait(200, g);
      p.eyes = 'center';
      const x0 = me.x, y0 = me.y - me.jump;
      me.jump = 0; me.y = y0;
      const dist = Math.hypot(end.x - x0, end.y - y0), high = clamp(dist * 0.22, 8 * s, 34 * s);
      let next = 0;
      await animate(clamp(dist / (SPEED * s), 1.1, 4.5) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), now = clockNow(), sway = Math.sin(now / 300) * 0.8 * s * Math.sin(Math.PI * t);
        me.s = Math.round(lerp(s, s1, clamp((t - 0.5) * 3, 0, 1)));
        // (up over what's between, never out of the top of the screen)
        me.x = lerp(x0, end.x, k);
        me.y = Math.max(Math.min(24 * s, y0, end.y), lerp(y0, end.y - SEAT * me.s, k) - 4 * high * k * (1 - k)) + sway;
        at.x = me.x; at.y = me.y + DEEP * me.s;
        me.rot = dir * 0.05 * Math.sin(now / 420) * Math.sin(Math.PI * t);
        if (now > next) {
          next = now + 80;
          fx.emit({ kind: 'square', x: at.x - dir * rand(7, 11) * s, y: at.y + rand(-1, 5) * s, vx: -dir * rand(1, 5) * s, vy: rand(1, 6) * s, g: 5 * s,
            life: rand(700, 1100), size: rand(0.7, 1.2), color: pick(STARS), shrink: true, wobble: true });
          if (chance(0.3)) fx.star(at.x - dir * rand(10, 14) * s, at.y + rand(-3, 5) * s, 620);
        }
      });
      // Off it steps, and up the trunk it goes again.
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      setShape(me, 'side', 'side', dir); snapShape(me);
      me.rot = 0;
      const y1 = me.y, beside = clamp(end.x + dir * 17 * s, 9 * s, env.W - 9 * s);
      await animate(320, g, t => {
        me.y = lerp(y1, end.y, t); me.jump = 4 * 3 * s * t * (1 - t);
        at.x = lerp(end.x, beside, easeInOut(t)); at.y = lerp(y1 + DEEP * s, end.y - 8 * s, t);
        cloud.size = lerp(0.75, 0.5, t);
      });
      Object.assign(me, { x: end.x, y: end.y, jump: 0, s: s1 });
      pulse(me, 'sideSquash');
      await wait(120, g);
      if ((beside - end.x) * dir > 10 * s) await suckUp(g, cloud, { ms: 620, up: 0 });
      else await animate(300, g, t => { cloud.k = 1 - t; });   // (no room beside it: it melts away)
    } finally {
      if (cloud) props.delete(cloud);
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
