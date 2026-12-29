// A storm in its hand: it holds out its hand, palm up, and stirs, and a little storm cloud gathers
// over it, dark and churning, rain pouring out of it onto the ground into a puddle while a gust
// whips about. Then it closes its hand: the cloud thins away into sparkles, the sun glints on the
// puddle, and the puddle soaks away. The sea's moods are its to command.
//
// The rain and puddle are its outfit's sea (water.js).

import { env, wait, animate, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { waterOf, pool, drops } from './water.js';

const CLOUD = ['#4E5A68', '#66727F', '#8794A1', '#B3BDC7'];   // dark to light
const PUFFS = [[-4, 0, 2.6], [0, -1, 3.4], [4, 0, 2.6], [-1.5, 1, 2.4], [2, 1, 2.4]];   // the cloud's puffs: x, y, radius (its pixels)

export default {
  label: 'Small storm',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, water = waterOf(me);
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const cloud = { kind: 'storm', owner: me, alpha: 1, k: 0, at: { x: 0, y: 0 }, drawFront(now) {
      if (cloud.k <= 0.05) return;
      const ctx = env.ctx, a = ctx.globalAlpha, list = new Map(), churn = now / 260;
      PUFFS.forEach(([px, py, r], i) => {
        const R = r * cloud.k, cx = px * cloud.k + Math.sin(churn + i * 1.7) * 0.6, cy = py * cloud.k + Math.cos(churn * 1.3 + i) * 0.4;
        for (let y = -Math.ceil(R); y <= Math.ceil(R); y++) for (let x = -Math.ceil(R); x <= Math.ceil(R); x++) {
          if (Math.hypot(x, y) > R + 0.2) continue;
          const X = Math.round(cx + x), Y = Math.round(cy + y), shade = y < -R * 0.4 ? 2 + (i === 1 ? 1 : 0) : y > R * 0.3 ? 0 : 1;
          const key = X * 1000 + Y;
          if (!list.has(key) || list.get(key)[2] < shade) list.set(key, [X, Y, shade]);
        }
      });
      ctx.globalAlpha = a * Math.min(1, cloud.k * 1.5);
      for (const [x, y, shade] of list.values()) { ctx.fillStyle = CLOUD[shade]; ctx.fillRect(Math.round(cloud.at.x + (x - 0.5) * s), Math.round(cloud.at.y + y * s), s, s); }
      ctx.globalAlpha = a;
    } };
    props.add(cloud);
    let puddle = null;
    try {
      // Its hand out, palm up, and it stirs: the cloud gathers over it.
      p.armL = 'hold'; p.eyes = 'left';
      const above = () => { const h = handPoint(me, 'L'); return { x: h.x - 6 * s, y: h.y - 9 * s }; };
      await animate(900, g, t => {
        cloud.at = above(); cloud.k = easeOut(t);
        p.armL = Math.sin(t * 18) > 0 ? 'hold' : 1.35;                      // stirring
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: cloud.at.x + rand(-9, 9) * s, y: cloud.at.y + rand(-3, 3) * s, vx: rand(-14, 14) * s, life: 300, size: 0.5, color: pick(CLOUD.slice(2)), fade: 0.8 });
      });
      p.armL = 'hold';
      // Rain pours out of it into a puddle on the ground, and a gust whips about.
      const ground = me.y, under = () => ({ x: cloud.at.x, y: ground });
      puddle = pool(me, under().x, ground, water, { r: 0 });
      await animate(2200, g, t => {
        cloud.at = above();
        for (let k = 0; k < 3; k++) {
          const x = cloud.at.x + rand(-6, 6) * s, y = cloud.at.y + 3 * s;
          fx.emit({ kind: 'square', x, y, vx: -2 * s, vy: 60 * s, life: (ground - y) / (60 * s) * 1000, size: 0.45, color: pick([water[1], water[2]]), fade: 0.9 });
        }
        puddle.r = 7 * easeOut(Math.min(1, t * 1.6)); puddle.x = under().x;
        if (Math.random() < 0.25) drops(me, under().x + rand(-6, 6) * s, ground, water, { n: 1, speed: 8 });
        if (Math.random() < 0.06) fx.emit({ kind: 'square', x: me.x + rand(-14, 14) * s, y: me.y - rand(3, 12) * s, vx: 40 * s, life: 260, size: 0.4, color: '#FFFFFF', fade: 0.6 });   // a gust
        me.rot = Math.sin(t * 30) * 0.01;
      });
      me.rot = 0;
      // It closes its hand: the cloud thins away into sparkles, and the sun glints on the puddle.
      p.armL = 'side'; p.eyes = 'center';
      await animate(500, g, t => { cloud.k = 1 - t; if (Math.random() < 0.5) fx.star(cloud.at.x + rand(-6, 6) * s, cloud.at.y + rand(-3, 3) * s, 300); });
      pulse(me, 'stretch');
      fx.star(puddle.x + 2 * s, ground - s, 500);
      await wait(500, g);
      await animate(600, g, t => { puddle.r = 7 * (1 - easeInOut(t)); });
    } finally {
      props.delete(cloud);
      if (puddle) props.delete(puddle);
      Object.assign(p, { armL: 'side', eyes: 'center' });
      me.rot = 0;
    }
    await wait(200, g);
  },
};
