// Fire from all three heads, Cerberus's: it turns side-on, rears back with all three jaws wide
// open and draws in a breath, its fire gathering in its mouths. Then three roaring streams of fire
// pour out at the pest at once, set the ground ablaze and burn it up in a pillar of fire. Smoke
// curls from its noses afterwards.
//
// For a companion with three heads (heads.js: Cerberus); the fire is its own (fire.js).

import { wait, animate, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { fireOf, burning, pillar } from './fire.js';
import { headsOf, mouthOf } from './heads.js';
import { smoke } from './souls.js';

export default {
  label: 'Breathes fire from all three heads',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground() - s, mite.y - 1.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const heads = headsOf(me), st = heads.st;
    try {
      // It rears back, jaws wide, and draws in a breath; its fire gathers in its mouths.
      for (const h of st) h.open = 2;
      await animate(560, g, t => {
        me.rot = -dir * 0.1 * easeOut(t);
        for (let i = 0; i < 3; i++) if (Math.random() < 0.5) {
          const m = mouthOf(me, i), a = rand(0, Math.PI * 2), d = rand(5, 9) * s, life = rand(200, 300);
          fx.emit({ kind: 'square', x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life * 1000, vy: -Math.sin(a) * d / life * 1000,
            life, size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
        }
      });
      // Three streams of fire at it.
      pulse(me, 'stretch');
      let lit = false;
      await animate(950, g, t => {
        me.rot = -dir * 0.1 * (1 - easeOut(Math.min(1, t * 4))) + dir * 0.03;
        const reach = Math.min(1, t * 4);
        for (let i = 0; i < 3; i++) {
          const m = mouthOf(me, i), q = target(), dx = q.x - m.x, dy = q.y - m.y, len = Math.hypot(dx, dy) || 1;
          for (let k = 0; k < 4; k++) {
            const along = rand(0, reach), spread = rand(-1, 1) * along * 2 * s, speed = rand(70, 120) * s;
            fx.emit({ kind: 'square', x: m.x + dx * along * 0.25 + (-dy / len) * spread, y: m.y + dy * along * 0.25 + (dx / len) * spread,
              vx: dx / len * speed, vy: dy / len * speed, life: Math.min(480, len / speed * 1000 * rand(0.6, 1)), size: rand(0.5, 1), color: pick(fire), shrink: true, fade: 1 });
          }
        }
        if (reach >= 1 && !lit) {
          lit = true;
          pillar(me, mite.x, ground(), fire, { w: 2, h: 13, ms: 900 });
          burning(me, mite.x, ground(), fire, { wide: 5, tall: 4, life: 1800 });
          mite.hit = 1;
        }
        if (lit && t > 0.6 && mite.alive) killMite(mite);
      });
      // Jaws shut; smoke from its noses.
      for (const h of st) h.open = 0;
      await animate(260, g, t => { me.rot = dir * 0.03 * (1 - t); });
      me.rot = 0;
      for (let i = 0; i < 3; i++) { const m = mouthOf(me, i); smoke(me, m.x, m.y - s, 3, 1); }
      await wait(380, g);
    } finally {
      heads.done();
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
