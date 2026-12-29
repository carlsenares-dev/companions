// Scratching the yard like a hen (the hut on chicken legs): side-on it rakes the ground behind it,
// one foot and then the other, dirt flying, takes a step back and looks at what turned up. A grain
// of corn! Down goes its porch like a beak, peck, peck, and a pleased little puff comes out of the
// chimney.

import { wait, animate, chance, rand, pick, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { legsTo, puff } from './hutparts.js';

const DIRT = ['#8A6A4A', '#A98A66', '#6B4F36', '#C4A77F'];
const CORN = [[0, 0, '#F7C53B'], [1, 0, '#D9941E'], [0, -1, '#FFE48A'], [1, -1, '#F7C53B']];
const TIP = 0.6;                 // how far it tips forward to peck (radians)
const BEAK = 9;                // how far in front of its middle its porch comes down (its pixels)

// Tipped forward by k (0..1), its knees bent and its toes kept on the ground.
function tip(me, dir, k) {
  me.rot = dir * TIP * k;
  me.jump = 2 * me.s * k;
  legsTo(me, me.shapes.side.leg - Math.round(2 * k));
}

export default {
  label: 'Finds corn',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1;
    standHere(me);
    const x = me.x;
    let corn = null;
    me.rotAround = 'feet';
    try {
      setShape(me, 'side', 'side', dir);
      await wait(320, g);
      // Two rakes with one foot, two with the other.
      p.legs = 'walk';
      for (let k = 0; k < 4; k++) {
        const foot = k < 2 ? 1 : -1;
        await animate(130, g, t => { p.stride = foot * -0.9 * t; });
        await animate(150, g, t => { p.stride = foot * (-0.9 + 2.2 * t); me.rot = dir * 0.05 * Math.sin(Math.PI * t); });
        for (let i = 0; i < 7; i++) {
          fx.emit({ kind: 'square', x: x - dir * rand(0, 3) * s, y: me.y - s, vx: -dir * rand(8, 22) * s, vy: -rand(8, 20) * s, g: 70 * s,
            life: rand(340, 560), size: rand(0.5, 1), color: pick(DIRT), fade: 0.9 });
        }
        await animate(90, g, t => { p.stride = foot * 1.3 * (1 - t); });
        me.rot = 0;
        if (k === 1) await wait(160, g);
      }
      p.legs = 'stand'; p.stride = 0;
      // What's that?
      const place = me.anchor?.ledge.geom(), at = x + dir * BEAK * s;
      if (!place || (at > place.x1 && at < place.x2)) {
        corn = { kind: 'corn', owner: me, x: at, y: me.y, draw(now) { blit(CORN, corn.x - s, corn.y - s, s, now, null); } };
        props.add(corn);
      }
      p.eyes = 'wide';
      await wait(520, g);
      for (let k = 0; k < 2; k++) {
        await animate(220, g, t => tip(me, dir, easeInOut(t)));
        fx.burst(at, me.y - s, s, DIRT, 4, 6, 30, 260);
        if (k && corn) { props.delete(corn); corn = null; }
        await wait(60, g);
        await animate(200, g, t => tip(me, dir, 1 - easeInOut(t)));
        await wait(k ? 60 : 180, g);
      }
      // It swallows, and is pleased.
      me.rot = 0;
      p.eyes = 'closed';
      await animate(260, g, t => { me.bob = Math.round(Math.sin(Math.PI * t)) * s; });
      me.bob = 0;
      puff(me, { n: 5, power: 1.3 });
      await wait(480, g);
    } finally {
      if (corn) props.delete(corn);
      me.rot = 0; me.bob = 0; me.jump = 0;
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(240, g);
  },
};
