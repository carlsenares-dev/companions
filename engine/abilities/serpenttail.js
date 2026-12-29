// Its serpent tail picks a fight: the snake at the end of its tail rears up over its back and hisses
// at the heads, tongue flicking; all three heads round on it and bark, and off it goes, round and
// round after its own tail (tailchase.js), until it stops, dizzy.
//
// For a companion with three heads (heads.js: Cerberus) and a tail in two pieces in its side view
// (the serpent's head on its "tip").

import { during } from '../records.js';
import { wait, animate, chance, rand } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { headsOf, barkLines } from './heads.js';
import tailchase from './tailchase.js';

// Where the end of its tail is on screen (the serpent's mouth), from its design's tail and the
// pose's turn of it.
function tailEnd(me) {
  const tail = me.design.body.side?.tail;
  if (!tail) return { x: me.x, y: me.y - 8 * me.s };
  const root = pointOf(me, tail.at), s = me.s, f = me.face;
  const a1 = (tail.angle ?? 90) * Math.PI / 180 + (me.pose.tail || 0), n1 = tail.art.length - tail.art[0].length;
  const mid = { x: root.x - f * Math.sin(a1) * n1 * s, y: root.y + Math.cos(a1) * n1 * s };
  const a2 = a1 + (tail.tip?.angle ?? 0) * Math.PI / 180, n2 = tail.tip ? tail.tip.art.length : 0;
  return { x: mid.x - f * Math.sin(a2) * n2 * s, y: mid.y + Math.cos(a2) * n2 * s };
}

export default {
  label: 'Fights tail',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, face = chance(0.5) ? 1 : -1;
    if (me.anchor?.rest !== 'stand' || !me.design.body.side?.tail) return;
    setShape(me, 'side', 'side', face);
    await wait(300, g);
    const heads = headsOf(me), st = heads.st;
    try {
      // The serpent rears up over its back, and hisses, tongue flicking.
      await animate(500, g, t => { p.tail = 0.9 * t; });
      for (let k = 0; k < 6; k++) {
        p.tail = 0.9 + (k % 2 ? 0.08 : -0.08);
        const e = tailEnd(me);
        fx.emit({ kind: 'square', x: e.x + face * s, y: e.y, vx: face * rand(4, 10) * s, vy: rand(-3, 3) * s, life: 200, size: 0.45, color: k % 2 ? '#E0304A' : '#FFFFFF', fade: 0.9 });
        await wait(110, g);
      }
      // All three heads round on it and bark.
      fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: (me.bbox ? me.bbox.t : me.y - 16 * s) - 3 * s, vy: -3 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
      pulse(me, 'stretch');
      for (let k = 0; k < 4; k++) {
        const i = k % 3;
        st[i].open = 1; barkLines(me, i, -face);
        await wait(140, g);
        st[i].open = 0;
        await wait(60, g);
      }
      await animate(250, g, t => { p.tail = 0.9 * (1 - t); });
    } finally {
      heads.done();
      p.tail = 0;
    }
    // And after it, round and round.
    await during(g, 'tailchase', () => tailchase.idle(g));
  },
};
