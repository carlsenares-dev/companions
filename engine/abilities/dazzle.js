// A dazzling flash of beauty, the goddess of beauty's way close by (Aphrodite): she turns to the
// pest and strikes a pose, a hand behind her head; a twinkle runs over her, a wink, and she shines:
// a starburst of light bursts out of her and a ring of it rolls out over the pest. Dazzled, it
// reels, little hearts circling over its head, and keels over. In a duel the other reels the same
// way, hearts round its head, and shakes it off.
//
// The light is her love's colors (hearts.js), so each outfit shines its own way.

import { env, wait, animate, lerp, rand, hash, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { loveOf, floatHeart, swoon, overHead } from './hearts.js';

const RAY = 16;              // how long her longest rays grow (her pixels)

// She glows: every color blended toward her light by k.
const glowing = (light, k) => color => (color[0] === '#' ? blendHex(color.slice(0, 7), light, k) : color);

// The starburst: eight rays of light out of `at()` (four long, four short), `reach` 0..1 of their
// length, twinkling; and a ring of sparkles rolling out to `ring` of her pixels.
function burstProp(me, at, light) {
  const prop = { kind: 'dazzle', owner: me, alpha: 1, reach: 0, ring: 0 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, q = at(), X = Math.round(q.x), Y = Math.round(q.y);
    const dot = (c, r, col) => { ctx.fillStyle = col; ctx.fillRect(X + Math.round((c - 0.5) * s), Y + Math.round((r - 0.5) * s), s, s); };
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a));
      const n = Math.round(prop.reach * RAY * (k % 2 ? 0.55 : 1));
      for (let d = 2; d <= n; d++) {
        if (hash(k, d, Math.floor(now / 60)) < 0.12) continue;           // a twinkle along it
        dot(dx * d, dy * d, light[Math.min(3, Math.floor((d / Math.max(n, 1)) * 3.2))]);
      }
    }
    if (prop.reach > 0) { dot(0, 0, light[0]); dot(1, 0, light[1]); dot(-1, 0, light[1]); dot(0, 1, light[1]); dot(0, -1, light[1]); }
    // The ring: sparkles on a flattened circle rolling out over the ground.
    if (prop.ring > 2) {
      const R = prop.ring;
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * Math.PI * 2 + now / 300;
        if (hash(k, 3, Math.floor(now / 80)) < 0.3) continue;
        dot(Math.cos(a) * R, Math.sin(a) * R * 0.3 + 9, light[k % 3 === 0 ? 0 : 1 + (k % 2)]);
      }
    }
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'A dazzling flash of beauty',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = loveOf(me);
    const heart = () => ({ x: me.x, y: me.y - 12 * s });
    let flash = null, dizzy = null;
    try {
      // She strikes a pose: a hand behind her head, her eyes on it.
      setShape(me, 'normal', 'front');
      await wait(120, g);
      Object.assign(p, { armR: dir > 0 ? 'side' : 'head', armL: dir > 0 ? 'head' : 'side', eyes: dir > 0 ? 'right' : 'left' });
      pulse(me, 'stretch');
      // A twinkle runs over her, up from her gown to her crown...
      for (let k = 0; k < 4; k++) {
        fx.star(me.x + rand(-5, 5) * s, me.y - (4 + k * 5) * s, 360);
        await wait(90, g);
      }
      // ...a wink...
      p.eyes = 'closed';
      await wait(160, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      fx.star(me.x + dir * 3 * s, me.y - 11 * s, 420);
      await wait(120, g);
      // ...and she shines.
      flash = burstProp(me, heart, light);
      const far = Math.abs(mite.x - me.x) / s;
      await animate(260, g, t => { flash.reach = easeOut(t); me.tint = glowing(light[1], 0.6 * t); });
      fx.burst(heart().x, heart().y, s, light, 16, 16, 0, 420);
      await animate(320, g, t => { flash.ring = lerp(3, far + 2, easeOut(t)); });
      // It's dazzled: it reels, hearts circling over its head.
      mite.hit = 1;
      dizzy = swoon(me, () => overHead(mite, s), { n: 3, r: 4 });
      await animate(300, g, t => { flash.alpha = 1 - t; me.tint = glowing(light[1], 0.6 * (1 - t)); });
      props.delete(flash); flash = null;
      me.tint = null;
      mite.hit = 0;
      Object.assign(p, { armR: 'side', armL: 'side' });
      if (!mite.foe) {
        await miteTo(g, mite, mite.x + dir * 2 * s, 220);
        await miteTo(g, mite, mite.x - dir * 3 * s, 260);
      } else await wait(480, g);
      await wait(200, g);
      // It keels over (in a duel it shakes it off), and she's pleased with herself.
      props.delete(dizzy); dizzy = null;
      killMite(mite);
      p.eyes = 'closed';
      floatHeart(me, me.x + dir * 3 * s, me.y - 20 * s, { size: 1 });
      await wait(380, g);
    } finally {
      if (flash) props.delete(flash);
      if (dizzy) props.delete(dizzy);
      me.tint = null;
      Object.assign(p, { armR: 'side', armL: 'side', eyes: 'center' });
    }
    await wait(150, g);
  },
};
