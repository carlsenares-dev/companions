// The ankh, the key of life (Bastet): she sits up and a golden ankh rises before her in a glint; it
// shines, and a ray of its light falls on the pest. The pest glows gold all over and, in a burst of
// light, is changed into a sacred scarab, the beetle of the rising sun, which spreads its wings and
// flies off up into the sky, sparkling. In a duel the light lands as a blow, dazzling the other.
//
// The ankh is drawn like her sistrum (sistrum.js), in her outfit's gold (sunlight.js).

import { env, wait, animate, lerp, rand, hash, easeOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { sitDown, standUp } from './sitdown.js';
import { drawTurned } from './weapons.js';
import { glint } from './moonlight.js';
import { sunOf, sparkle } from './sunlight.js';
import { beforeHer } from './sistrum.js';

// The ankh, standing on its foot at (0, 0): its loop, the crossbar and the stem.
const ANKH = [
  '.YGY.',
  'G...G',
  'G...G',
  '.GgG.',
  'GGGGG',
  '..G..',
  '..G..',
  '..g..',
];
function ankhPx(sun) {
  const color = { Y: sun[1], G: sun[2], g: sun[3] };
  return ANKH.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - ANKH.length, color[ch]]])));
}
// The middle of its loop, from its foot (her pixels).
const LOOP = 6.5;

// A sacred scarab flying, its wings up or down: [col, row, color] round its middle.
function scarabPx(sun, up) {
  const wing = up ? [[-2, -2], [-1, -1], [2, -2], [1, -1]] : [[-2, 0], [-1, 0], [2, 0], [1, 0]];
  return [[0, -1, sun[3]], [0, 0, sun[2]], [0, 1, sun[2]], ...wing.map(([c, r]) => [c, r, sun[1]])];
}

export default {
  label: 'Turns it into a sacred scarab',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, sun = sunOf(me);
    const at = beforeHer(me, dir);
    let ankh = null, ray = null, halo = null, scarab = null;
    try {
      await sitDown(g, dir);
      // The ankh rises before her in a glint.
      ankh = { kind: 'ankh', owner: me, alpha: 0, lift: 0 };
      const foot = () => { const q = at(); return { x: q.x, y: q.y - ankh.lift * s }; };
      ankh.drawFront = now => { const q = foot(); drawTurned(ankhPx(sun), q.x, q.y, s, 0.06 * Math.sin(now / 300), null, now); };
      props.add(ankh);
      await animate(450, g, t => { ankh.alpha = t; ankh.lift = 4 * easeOut(t); });
      const loop = () => { const q = foot(); return { x: q.x, y: q.y - LOOP * s }; };
      glint(me, loop().x, loop().y, { color: sun[0], arm: 3, life: 600 });
      await wait(300, g);
      // A ray of its light falls on the pest, and it glows gold all over.
      ray = { kind: 'ray', owner: me, alpha: 1, k: 0 };
      ray.drawFront = now => {
        const a = loop(), b = { x: mite.x, y: mite.y - 2 * s }, n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / s));
        const ctx = env.ctx, u = Math.max(1, Math.round(s * 0.7));
        for (let i = 0; i <= n * ray.k; i++) {
          if (hash(i, 5, Math.floor(now / 70)) < 0.2) continue;
          ctx.fillStyle = i % 3 ? sun[1] : sun[0];
          ctx.fillRect(Math.round(lerp(a.x, b.x, i / n) - u / 2), Math.round(lerp(a.y, b.y, i / n) + Math.sin(i * 0.9 + now / 90) * 0.4 * s - u / 2), u, u);
        }
      };
      props.add(ray);
      await animate(300, g, t => { ray.k = t; });
      mite.hit = 1;
      // (A halo of gold round it, sparkles rising off it.)
      halo = { kind: 'halo', owner: me, alpha: 0 };
      halo.drawFront = now => {
        const ctx = env.ctx, a = ctx.globalAlpha, R = 4 + Math.sin(now / 90) * 0.6;
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = sun[1];
        for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
          if (Math.hypot(x, y) <= R) ctx.fillRect(Math.round(mite.x + x * s - s / 2), Math.round(mite.y - 2 * s + y * s * 0.8 - s / 2), s, s);
        }
        ctx.globalAlpha = a;
      };
      props.add(halo);
      await animate(600, g, t => {
        halo.alpha = Math.min(1, t * 3);
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: mite.x + rand(-3, 3) * s, y: mite.y - rand(0, 4) * s, vy: -5 * s, life: 400, size: 0.5, color: sun[1], shrink: true, fade: 0.9 });
      });
      mite.hit = 0;
      // In a burst of light it's changed into a sacred scarab, which flies off into the sky.
      const x0 = mite.x, y0 = mite.y - 2 * s;
      fx.burst(x0, y0, s, sun.slice(0, 3), 14, 12, 0, 460);
      fx.star(x0, y0 - s, 480);
      if (mite.foe) killMite(mite);                                    // (the other is only dazzled)
      else { mite.alive = false; props.delete(mite); }
      props.delete(ray); props.delete(halo); ray = halo = null;
      if (!mite.foe) {
        scarab = { kind: 'scarab', owner: me, alpha: 1, x: x0, y: y0 };
        scarab.drawFront = now => blit(scarabPx(sun, Math.floor(now / 90) % 2 === 0), scarab.x, scarab.y, s, now, null);
        props.add(scarab);
        await animate(1300, g, t => {
          scarab.x = x0 + dir * 14 * s * t + Math.sin(t * 9) * 2 * s; scarab.y = y0 - 40 * s * t * t - 6 * s * t;
          scarab.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
          if (Math.random() < 0.3) fx.emit({ kind: 'square', x: scarab.x, y: scarab.y + s, vy: 2 * s, life: 400, size: 0.45, color: sun[1], shrink: true, fade: 0.9 });
        });
      } else await wait(300, g);
      // The ankh sinks away in a glint.
      sparkle(me, loop().x, loop().y, 6, 6);
      await animate(300, g, t => { ankh.alpha = 1 - t; });
    } finally {
      for (const o of [ankh, ray, halo, scarab]) if (o) props.delete(o);
    }
    await standUp(g);
  },
};
