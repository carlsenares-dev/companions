// Asleep, the one from Munch's painting is quiet at last, a hand under its cheek, and so is the sky: it comes up behind it in blue, with a few
// stars, and hardly moves. Now and then there's a bad dream, and a streak of orange in it, and then that goes, too.

import { env, wait, animate, hash, rand, easeInOut, clamp } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { overHead } from './anybody.js';
import { skyProp } from './skywaves.js';

const DREAM = 2600;              // how long a bad dream is (ms)

// A few stars and the moon in the sky of `sky`.
function stars(me, sky) {
  const o = { kind: 'nightstars', owner: me, layer: -1, alpha: 1 };
  o.draw = now => {
    if (sky.big < 0.4) return;
    const q = sky.at(), s = me.s, ctx = env.ctx, box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(q.x) + c * s, Math.round(q.y) + r * s, w * s, h * s); };
    ctx.save();
    const a0 = ctx.globalAlpha * clamp((sky.big - 0.4) / 0.4, 0, 1) * (1 - 0.7 * sky.heat);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + 0.5, d = 0.55 + 0.28 * hash(k, 2, 7), c = Math.round(Math.cos(a) * sky.wide * d), r = Math.round(-Math.abs(Math.sin(a)) * sky.tall * d) + 2;
      ctx.globalAlpha = a0 * (0.55 + 0.45 * Math.sin(now / 620 + k * 1.7));
      box(c, r, 1, 1, '#FFF3C4');
      if (k % 3 === 0) { ctx.globalAlpha *= 0.5; box(c - 1, r, 3, 1, '#FFF3C4'); box(c, r - 1, 1, 3, '#FFF3C4'); }
    }
    ctx.globalAlpha = a0;
    for (const [c, r, w] of [[10, -11, 3], [9, -10, 2], [9, -9, 2], [9, -8, 2], [10, -7, 3]]) box(c, r, w, 1, '#FFE9A8');
    ctx.restore();
  };
  props.add(o);
  return o;
}

export default {
  label: 'Sleeps, and so does the sky',
  sleep: {
    zeds: me => overHead(me),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { variant: 'calm', armL: 'side', armR: 'side', eyes: 'center' });
      const sky = skyProp(me, { heat: 0, wide: 21, tall: 15 });
      sky.fast = 0.35;
      me.napGear = { sky, stars: stars(me, sky), next: 0, t0: 0 };
      // It looks up at it. There's nothing to scream about.
      p.eyes = 'up';
      await animate(1300, g, t => { sky.big = easeInOut(t); });
      await wait(300, g);
      p.eyes = 'closed'; await wait(350, g);
      p.variant = 'asleep';
      me.rotAround = 'feet';
      await animate(500, g, t => { me.rot = 0.07 * easeInOut(t); });
    },
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      const { sky } = gear, p = me.pose;
      gear.next ||= now + rand(3000, 5000);
      me.rotAround = 'feet';
      me.rot = 0.07 + 0.012 * Math.sin(now / 1500);
      if (now > gear.next) { gear.t0 = now; gear.next = now + rand(9000, 16000); }
      const t = gear.t0 ? (now - gear.t0) / DREAM : 1, bad = t < 1 ? Math.sin(Math.PI * t) : 0;
      sky.heat = 0.55 * bad; sky.fast = 0.35 + 2 * bad;
      p.pace = 0.4 + 2.5 * bad;
      if (bad > 0.4) me.rot += 0.02 * Math.sin(now / 24) * bad;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, gear = me.napGear, r = me.rot;
      p.variant = 'calm'; p.pace = 1;
      await animate(300, g, t => { me.rot = r * (1 - t); });
      me.rot = 0; me.napGear = null;
      if (gear) { const gone = () => { props.delete(gear.sky); props.delete(gear.stars); }, b = gear.sky.big; animate(700, g, t => { gear.sky.big = b * (1 - easeInOut(t)); }).then(gone, gone); }
      await wait(250, g);
      p.variant = null;
    },
    cutShort(me) {
      for (const o of [me.napGear?.sky, me.napGear?.stars]) if (o) props.delete(o);
      Object.assign(me, { rot: 0 }); Object.assign(me.pose, { variant: null, pace: 1 });
    },
  },
};
