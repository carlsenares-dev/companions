// Her gaze turns it to stone (Medusa). Side-on she fixes it with her eyes: her snakes rear and hiss,
// her eyes kindle gold, and the Gorgon's stare reaches out to it (stone.js). Grey stone creeps up
// over it from the ground, a moment of stillness, and the stone cracks and crumbles to rubble. In a
// duel the other turns to stone where it stands, grey all over and frozen as it was, until the
// stone cracks and it shakes itself free in a shower of chips.
//
// For a design with block or bead eyes and her snakes' "hiss" look (snakehair.js).

import { env, wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { GLARE, stoned, beams, crust, crumble } from './stone.js';
import { eyesOf, hissOff } from './snakehair.js';

const KINDLE = ['#FFFFFF', '#FFF6C8', '#FFE14A'];

// Her eyes glowing gold, `size` 0..1: a bright spot with rays of light around it, flickering.
function glowOf(me) {
  const glow = { kind: 'glow', owner: me, alpha: 1, size: 0 };
  glow.drawFront = now => {
    const ctx = env.ctx, s = me.s, on = 0.5 + 0.5 * Math.sin(now / 45), reach = Math.round(glow.size * 2);
    const px = (x, y) => ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    for (const e of eyesOf(me)) {
      ctx.globalAlpha = 0.6 * glow.size * on; ctx.fillStyle = KINDLE[2];
      for (let k = 1; k <= reach; k++) { px(e.x - k * s, e.y); px(e.x + k * s, e.y); px(e.x, e.y - k * s); px(e.x, e.y + k * s); }
      ctx.globalAlpha = glow.size; ctx.fillStyle = KINDLE[on > 0.5 ? 0 : 1];
      px(e.x, e.y);
    }
    ctx.globalAlpha = 1;
  };
  props.add(glow);
  return glow;
}

export default {
  label: 'Her gaze turns it to stone',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, foe = mite.foe;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y) - 2 * s });
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(180, g);
    let glow = null, ray = null, stone = null, tint = null, pace = null;
    const thaw = () => {
      if (tint && foe.tint === tint) foe.tint = null;
      if (pace !== null && foe.pose.pace === 0) foe.pose.pace = pace;
      tint = null; pace = null;
    };
    try {
      // Her snakes rear and hiss, and her eyes kindle...
      p.variant = 'hiss';
      glow = glowOf(me);
      await animate(420, g, t => { glow.size = easeOut(t); if (Math.random() < 0.25) hissOff(me); });
      for (const e of eyesOf(me)) fx.burst(e.x, e.y, s, KINDLE, 6, 6, 0, 300);
      // ...and her stare reaches out and touches it.
      ray = beams(me, () => eyesOf(me), target);
      await animate(240, g, t => { ray.reach = easeOut(t); });
      const q = target();
      fx.burst(q.x, q.y, s, [...GLARE, ...mite.colors.slice(0, 1)], 10, 9, 0, 340);
      mite.hit = 1;
      if (foe) {
        // Turned to stone where it stands: her stare holds it, grey and still (fights.js).
        if (mite.mode === 'on') { mite.still = true; mite.x = mite.x; }
        if (mite.mode === 'held') { tint = stoned; foe.tint = tint; pace = foe.pose.pace ?? 1; foe.pose.pace = 0; }
        await wait(160, g);
      } else {
        stone = crust(mite, ground);
        await animate(520, g, t => { stone.level = t; });
      }
      mite.hit = 0;
      await animate(220, g, t => { ray.alpha = 1 - t; glow.size = 1 - t; });
      props.delete(ray); ray = null;
      props.delete(glow); glow = null;
      p.variant = null;
      // A moment of stillness; the stone cracks, and crumbles away.
      await wait(foe ? 900 : 450, g);
      if (stone) stone.cracked = true;
      if (tint) fx.burst(foe.x, foe.y - 6 * foe.s, foe.s, ['#6E6862', '#8F8880'], 6, 4, 30, 300);
      pulse(me, 'sideSquash');
      await wait(260, g);
      crumble(mite.x, (foe && tint ? foe.y - 6 * foe.s : ground() - 3 * s), s);
      if (stone) { props.delete(stone); stone = null; }
      thaw();
      killMite(mite);
    } finally {
      if (ray) props.delete(ray);
      if (glow) props.delete(glow);
      if (stone) props.delete(stone);
      if (foe) thaw();
      if (p.variant === 'hiss') p.variant = null;
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
