// A bee comes by (Hannah): a tiny one, round her head in loops, and her eyes go round with it. She
// holds quite still, and it sits down on the tip of her beak. She looks at it with both eyes. When it
// flies off again she sees exactly which way.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, easeInOut, chance } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { chirp } from './flitahead.js';

// The bee, facing dir: two stripes, a head, and its wings (a blur in the air, folded when it sits).
function drawBee(b, now) {
  const d = b.dir, wing = b.sits ? -1 : Math.floor(now / 45) % 2 ? -1 : -2;
  const px = [[d, 0, '#3A2A20'], [0, 0, '#F5BC2F'], [-d, 0, '#3A2A20'], [-2 * d, 0, '#F5BC2F'], [0, -1, '#F5BC2F'], [-d, wing, '#CFE8F7'], [b.sits ? -2 * d : 0, b.sits ? -1 : wing - 1, '#E9F6FF']];
  blit(px, b.x, b.y, b.s, now, null);
}

// Where she has to look to see it.
function follow(me, b) {
  const dx = (b.x - me.x) / me.s, dy = (b.y - (me.y - 11 * me.s)) / me.s;
  me.pose.eyes = Math.abs(dx) < 4 ? (dy < 0 ? 'up' : 'down') : dx > 0 ? 'right' : 'left';
}

export default {
  label: 'Watches bee',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const side = chance(0.5) ? 1 : -1, bee = { kind: 'littlebee', owner: me, x: me.x + side * 26 * s, y: me.y - 24 * s, s: Math.max(1, Math.round(s * 0.7)), dir: -side, sits: false, alpha: 0 };
    bee.drawFront = now => drawBee(bee, now);
    props.add(bee);
    const go = (x, y) => { if (Math.abs(x - bee.x) > 0.2) bee.dir = Math.sign(x - bee.x); bee.x = x; bee.y = y; };
    // Two and a half times round her head, wider than her, closer every time.
    const ring = t => {
      const a = (side > 0 ? 0 : Math.PI) + side * -t * Math.PI * 5, r = lerp(17, 11, t);
      return { x: me.x + Math.cos(a) * r * s, y: me.y - (13 + Math.sin(a) * -5) * s + Math.sin(t * 40) * 0.6 * s };
    };
    const beak = () => { const q = pointOf(me, [6, 7]); return { x: q.x, y: q.y - s }; };
    try {
      const from = { x: bee.x, y: bee.y };
      await animate(700, g, t => { const q = ring(0), k = easeInOut(t); bee.alpha = Math.min(1, t * 3); go(lerp(from.x, q.x, k), lerp(from.y, q.y, k)); follow(me, bee); });
      await animate(3600, g, t => { const q = ring(t); go(q.x, q.y); follow(me, bee); });
      // It comes nearer. She doesn't move.
      p.eyes = 'wide';
      const near = { x: bee.x, y: bee.y };
      await animate(900, g, t => { const q = beak(), k = easeInOut(t); go(lerp(near.x, q.x, k), lerp(near.y, q.y, k) - Math.sin(Math.PI * t) * 3 * s); });
      bee.sits = true;
      p.eyes = 'center'; p.variant = 'crosseyed';
      const t0 = clockNow();
      while (clockNow() - t0 < 1900) { await tick(g); const q = beak(); bee.x = q.x; bee.y = q.y; }
      p.blink = true; await wait(130, g); p.blink = false;
      await wait(420, g);
      // Off it goes, straight home. That way!
      bee.sits = false; p.variant = null;
      const a = { x: bee.x, y: bee.y }, out = -side;
      setShape(me, 'side', 'side', out);
      p.eyes = 'wide';
      await animate(1000, g, t => { go(a.x + out * 34 * s * t * t, a.y - (6 + 16 * t) * s * t); bee.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; });
      props.delete(bee);
      p.eyes = 'center'; p.variant = 'call';
      chirp(me, 2);
      pulse(me, 'side');
      await animate(420, g, t => { me.jump = 4 * 2 * s * t * (1 - t); p.tail = 0.5 * Math.sin(2 * Math.PI * t); });
      await wait(300, g);
    } finally {
      props.delete(bee);
      me.jump = 0;
      Object.assign(p, { eyes: 'center', variant: null, tail: 0, blink: false });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
