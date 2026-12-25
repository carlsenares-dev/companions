// Pouncing on a pest and batting it about, the way a cat plays with what it caught (Bastet): she
// crouches low with her eyes fixed on it, wiggles her hindquarters, and springs; landing just short
// of it she sits up and swats it, once, twice, batting it along, and a last big swat sends it
// tumbling over. She sits there a moment, pleased with herself. In a duel each swat is a blow.

import { wait, clamp } from '../core.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { standUp } from './sitdown.js';
import { strike } from './catposes.js';
import { crouch, leapTo } from './catleap.js';

const SWISH = ['#FFFFFF', '#F4ECDD'];

// A swat's swish: a few streaks of air off her paw, at (x, y), going `dir`.
function swish(me, x, y, dir, big = false) {
  const s = me.s;
  for (let i = 0; i < (big ? 6 : 4); i++) {
    fx.emit({ kind: 'square', x: x + dir * i * s, y: y - (i - 1.5) * 1.2 * s, vx: dir * (big ? 22 : 14) * s, vy: (i - 1.5) * 2 * s, life: 200, size: 0.5, color: SWISH[i % 2], fade: 0.85 });
  }
}

export default {
  label: 'Pounces and bats it about',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    await crouch(g, dir);
    // The spring, landing just short of it on her surface.
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null;
    const land = () => {
      const q = base?.geom(), x = mite.x - dir * 12 * s;
      return q ? { x: clamp(x, q.x1 + 7 * s, q.x2 - 7 * s), y: q.y } : { x: me.x, y: me.y };
    };
    me.moving = true;
    try { await leapTo(g, land, { high: 7, speed: 90, trail: false }); } finally { me.moving = false; }
    const q = base?.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    await wait(140, g);
    // Up she sits, and swats it about.
    strike(me, 'sit', dir);
    p.eyes = 'center';
    await wait(220, g);
    for (let k = 0; k < 3 && mite.alive; k++) {
      const last = k === 2;
      strike(me, 'swat', dir);
      swish(me, me.x + dir * 6 * s, me.y - 6 * s, dir, last);
      mite.hit = 1;
      if (!last) await miteTo(g, mite, mite.x + dir * 3 * s, 130);
      else {
        await miteTo(g, mite, mite.x + dir * 6 * s, 170);
        killMite(mite);
      }
      mite.hit = 0;
      await wait(last ? 260 : 120, g);
      strike(me, 'sit', dir);
      await wait(last ? 200 : 240, g);
    }
    // Pleased with herself: eyes shut, a swish of the tail.
    p.eyes = 'closed';
    await wait(450, g);
    p.eyes = 'center';
    await standUp(g);
  },
};
