// Chasing its tail, like a fox (or a puppy): it spots its own tail, gives it a look, and goes
// round and round after it, faster and faster and then slowing down, the whole of it turning on
// the spot like a wheel. It stops dizzy: it wobbles, its eyes darting about while little stars
// circle over its head, then it shakes it off.

import { wait, animate, chance, rand, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';

const TURNS = 3;
const STAR = sprite(`
.Y.
YWY
.Y.
`, { Y: '#FFD84A', W: '#FFFBEA' }, -1, -1);
const DUST = ['#E9E2D8', '#D8CFC2'];

// Little stars circling over its head while it's dizzy, drawn in front of everyone.
function dizzyStars(me) {
  const stars = { kind: 'dizzy', owner: me, drawFront(now) {
    const s = me.s, k = Math.max(1, Math.round(s * 0.7)), top = me.bbox ? me.bbox.t : me.y - 14 * s;
    const rx = (me.shape.bw / 2 + 1) * s, cy = top - 2 * s;
    for (let i = 0; i < 3; i++) {
      const a = now / 260 + (i / 3) * 2 * Math.PI;
      blit(STAR, me.x + Math.cos(a) * rx - k / 2, cy + Math.sin(a) * 1.5 * s - k / 2, k, now, null);
    }
  } };
  props.add(stars);
  return stars;
}

export default {
  label: 'Chases tail',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    const dir = chance(0.5) ? 1 : -1;
    // There it is.
    p.eyes = 'up'; await wait(400, g);
    p.eyes = dir > 0 ? 'right' : 'left'; await wait(350, g);
    // Round and round after it.
    let stars = null;
    try {
      Object.assign(p, { legs: 'none', armL: 'none', armR: 'none' });
      me.rotAround = 'center';
      await animate(2400, g, t => {
        me.rot = dir * TURNS * 2 * Math.PI * easeInOut(t);
        me.jump = groundLift(me, me.rot) * s;
        if (t > 0.2 && t < 0.8 && Math.random() < 0.25) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * s, y: me.y - s, vx: rand(-10, 10) * s, vy: -rand(3, 7) * s,
          g: 40 * s, life: rand(250, 400), size: rand(0.5, 0.8), color: DUST[Math.floor(Math.random() * 2)], shrink: true, fade: 0.9 });
      });
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
      // Dizzy.
      stars = dizzyStars(me);
      await animate(1600, g, t => {
        me.rot = 0.12 * Math.sin(t * 13) * (1 - t);
        p.eyes = ['left', 'up', 'right', 'down'][Math.floor(t * 14) % 4];
      });
      props.delete(stars);
      // Shakes it off.
      me.rot = 0; p.eyes = 'closed';
      await animate(300, g, t => { me.bob = Math.round(Math.sin(t * 30) * 0.6 * s); });
      me.bob = 0;
      pulse(me, 'squash');
      fx.puff(me.x, me.y - 3 * s, s);
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      if (stars) props.delete(stars);
      me.rot = 0; me.jump = 0; me.bob = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
