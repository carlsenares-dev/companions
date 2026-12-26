// A pest! He rolls it one of those small cakes. It eats it, and is smaller. And smaller. And then there is hardly anything left of it.
// In a duel the other one gets it right in the mouth, and is very small and very cross for a moment.

import { wait, animate, clamp, lerp, rand, isCurrent } from '../core.js';
import { setShape, handPoint, pulse } from '../companion.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { grab, has, homeOf, put, throwOut } from './caught.js';
import { EMPTY, groundOf } from './weapons.js';

// A small cake with pink icing and a currant on it.
const CAKE = sprite(`
..K..
.PLP.
PPPPP
CcCcC
CCCCC`, { K: '#5B2A4A', P: '#F48FB1', L: '#FFD3E0', C: '#F0C27A', c: '#D79B4E' }, -3, -5);
const BITS = ['#F48FB1', '#F0C27A', '#FFD3E0', '#D79B4E'];
const TINY = 0.4;

export default {
  label: 'Eat me',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const cake = { kind: 'smallcake', owner: me, x: 0, y: 0, left: 1, rot: 0, alpha: 1, drawFront(now) { blit(CAKE.filter(([c]) => (c + 3) * dir + (dir > 0 ? 0 : 4) >= 5 * (1 - cake.left)), cake.x, cake.y, s, now, null); } };
    const inHand = () => { const h = handPoint(me, 'R'); return { x: h.x + dir * s, y: h.y - s }; };
    try {
      setShape(me, 'side', 'side', dir);
      await wait(duel ? 120 : 220, g);
      Object.assign(p, { grip: EMPTY, armR: 1.9, eyes: 'center' });
      Object.assign(cake, inHand()); props.add(cake);
      fx.star(cake.x, cake.y - 3 * s, 300);
      await animate(duel ? 240 : 420, g, () => Object.assign(cake, inHand()));
      p.armR = 1.1;
      // Over it flies: at the pest's feet, or at the other one's face.
      const from = { x: cake.x, y: cake.y }, to = () => (duel ? { x: mite.x, y: mite.y + 2 * s } : { x: mite.x - dir * 4 * s, y: groundOf(mite) }), far = Math.abs(to().x - from.x) / s;
      await animate(clamp(far * 8, 260, 460), g, t => { const q = to(); cake.x = lerp(from.x, q.x, t); cake.y = lerp(from.y, q.y, t) - 4 * clamp(far * 0.16, 4, 10) * s * t * (1 - t); });
      p.armR = 'side';
      if (duel) {
        const { x, y } = cake;
        props.delete(cake);
        fx.burst(x, y - 2 * s, s, BITS, 12, 14, 34, 420);
        if (!grab(mite)) { p.eyes = 'wide'; await wait(320, g); return; }
        const home = homeOf(mite), s0 = mite.s, small = Math.max(1, Math.round(s0 * TINY)), at = () => home();
        // Smaller, smaller.
        await animate(300, g, t => { const q = at(); put(mite, { x: q.x, y: q.y, s: Math.max(1, Math.round(lerp(s0, small, t))) }); });
        fx.puff(at().x, at().y - 2 * s, s, '#F9C9D8');
        // It jumps up and down down there.
        await animate(520, g, t => { const q = at(); put(mite, { x: q.x, y: q.y - 5 * small * Math.abs(Math.sin(t * Math.PI * 3)), s: small }); });
        if (has(mite)) await throwOut(g, mite, home, { s: s0, ms: 340, high: 9, turns: 1 });
        mite.down();
        await wait(120, g);
        return;
      }
      // It has a look at it, and then a bite.
      await wait(420, g);
      const x0 = mite.x, s0 = mite.s;
      for (let k = 1; k <= 3; k++) {
        await animate(210, g, t => { mite.x = x0 - dir * 1.5 * s * Math.sin(Math.PI * t); });
        cake.left = 1 - k / 3;
        fx.burst(cake.x, cake.y - 2 * s, s, BITS, 4, 6, 34, 320);
      }
      props.delete(cake);
      p.eyes = 'wide';
      await wait(300, g);
      for (let n = Math.round(s0) - 1; n >= 1; n--) {
        mite.s = n; mite.hit = 1; pulse(me, 'sideSquash');
        fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', '#F9C9D8'], 6, 9, 0, 300);
        await wait(90, g); mite.hit = 0;
        await wait(230, g);
      }
      p.eyes = 'down'; await wait(520, g);
      killMite(mite);
      for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: mite.x, y: groundOf(mite) - s, vx: rand(-5, 5) * s, vy: -rand(6, 12) * s, g: 40 * s, life: 420, size: 0.6, color: BITS[k], fade: 1 });
      await wait(260, g);
    } finally {
      props.delete(cake);
      if (isCurrent(g)) { Object.assign(p, { grip: null, armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    }
  },
};
