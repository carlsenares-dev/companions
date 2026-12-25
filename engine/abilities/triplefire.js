// Breathing fire: it turns side-on, rears back and draws in a breath, its fire gathering in its
// mouth. Then a roaring stream of fire pours out at the pest, sets the ground ablaze and burns it up
// in a pillar of fire. Smoke curls from its nose afterwards.
//
// One with three heads (heads.js: Cerberus) opens all three jaws and breathes from all of them at
// once; any other drawing from the front of its face. The fire is its own (fire.js).

import { wait, animate, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { fireOf, burning, pillar } from './fire.js';
import { headsOf, mouthOf } from './heads.js';
import { mouthOf as faceOf } from './anybody.js';
import { smoke } from './souls.js';

export default {
  label: 'Breathes fire',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground() - s, mite.y - 1.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const heads = Object.hasOwn(me.design.body, 'heads') ? headsOf(me) : null, st = heads?.st || [];
    const mouths = heads ? st.map((_, i) => () => mouthOf(me, i)) : [() => faceOf(me)], thick = heads ? 1 : 2;   // (one stream alone is thicker)
    try {
      // It rears back, draws in a breath, and its fire gathers at its mouth.
      for (const h of st) h.open = 2;
      await animate(560, g, t => {
        me.rot = -dir * 0.1 * easeOut(t);
        for (const mouth of mouths) if (Math.random() < 0.5 * thick) {
          const m = mouth(), a = rand(0, Math.PI * 2), d = rand(5, 9) * s, life = rand(200, 300);
          fx.emit({ kind: 'square', x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life * 1000, vy: -Math.sin(a) * d / life * 1000,
            life, size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
        }
      });
      // Fire at it.
      pulse(me, 'stretch');
      let lit = false;
      await animate(950, g, t => {
        me.rot = -dir * 0.1 * (1 - easeOut(Math.min(1, t * 4))) + dir * 0.03;
        const reach = Math.min(1, t * 4);
        for (const mouth of mouths) {
          const m = mouth(), q = target(), dx = q.x - m.x, dy = q.y - m.y, len = Math.hypot(dx, dy) || 1;
          for (let k = 0; k < 4 * thick; k++) {
            const along = rand(0, reach), spread = rand(-1, 1) * along * 2 * s, speed = rand(70, 120) * s;
            fx.emit({ kind: 'square', x: m.x + dx * along * 0.25 + (-dy / len) * spread, y: m.y + dy * along * 0.25 + (dx / len) * spread,
              vx: dx / len * speed, vy: dy / len * speed, life: Math.min(480, len / speed * 1000 * rand(0.6, 1)), size: rand(0.5, 1) * (heads ? 1 : 1.5), color: pick(fire), shrink: true, fade: 1 });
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
      // Done; smoke from its nose.
      for (const h of st) h.open = 0;
      await animate(260, g, t => { me.rot = dir * 0.03 * (1 - t); });
      me.rot = 0;
      for (const mouth of mouths) { const m = mouth(); smoke(me, m.x, m.y - s, 3, 1); }
      await wait(380, g);
    } finally {
      heads?.done();
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
