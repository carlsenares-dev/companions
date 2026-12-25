// Losing sight of itself (Lull): the blob with its face on it comes apart, as blobs do, and one eye floats up
// and the other stays down. Where's the other one? Each of them looks: this one to the left, that one to the
// right. They pass each other, back to back. Then they see each other, right across the glass, and run
// together, a bit crooked at first.

import { clockNow } from '../clock.js';
import { wait, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { takeWax, giveBack, drifting, glassPoint, waxColor } from './waxwork.js';
import { MID } from './waxblobs.js';

const R = 1.65;                  // how big each half is

export default {
  label: 'Loses sight of its other eye',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const q = takeWax(g, { ms: 420, more: 6 }), one = { blob: 0, look: 'center' }, two = { blob: 5, look: 'center' };
    const at = { a: null, b: null };                       // where each half should be
    const t0 = clockNow(), bobs = (o, now, k) => ({ ...o, y: o.y + 0.35 * Math.sin((now - t0) / 600 + k) });
    q.aim = (b, i, now) => (i === 0 ? at.a ? bobs(at.a, now, 0) : b : i === 5 ? at.b ? bobs(at.b, now, 2) : { ...q.blobs[0], r: 0.1 } : i === 1 ? b : { ...b, r: b.r * 0.72 });
    const look = async (a, b, ms) => { one.look = a; two.look = b; await wait(ms, g); };
    try {
      p.eyes = 'up'; await wait(600, g);
      p.eyes = 'center'; q.mouth = 'flat';
      q.blobs[5] = { ...q.blobs[0], r: 2.2, w: 1 };
      at.a = { x: MID - 0.6, y: 6.2, r: 1.9 }; at.b = { x: MID + 0.7, y: 8.8, r: 1.9 };
      await wait(420, g);
      // Apart.
      q.eyes = [one, two]; q.mouth = 'oh'; q.mouthOn = 5;
      at.a = { x: MID - 0.2, y: 4.3, r: R }; at.b = { x: MID + 1.3, y: 9.1, r: R };
      await look('wide', 'wide', 900);
      await look('left', 'right', 750);
      await look('right', 'left', 650);
      await look('up', 'down', 650);
      // Past each other, each looking the wrong way.
      at.a = { x: MID - 2.2, y: 9.1, r: R }; at.b = { x: MID + 0.6, y: 4.5, r: R };
      await look('up', 'down', 1500);
      await look('left', 'right', 800);
      at.a.x = MID - 2.4; at.a.y = 8.4; Object.assign(at.b, { x: MID + 2.4, y: 8.4 });
      await look('left', 'right', 1000);
      await look('right', 'right', 350);
      await look('right', 'left', 300);
      one.look = two.look = 'wide'; q.mouth = 'none';
      await wait(420, g);
      one.look = 'right'; two.look = 'left';
      q.ms = 170;
      at.a = { x: MID - 1.4, y: 7.4, r: 1.9 }; at.b = { x: MID + 1.4, y: 8.5, r: 1.9 };
      await wait(420, g);
      q.mouth = 'grin'; q.mouthOn = 0;
      for (const d of [-2, 0, 2]) { const spot = glassPoint(me, MID + d, 0); fx.emit({ kind: 'square', x: spot.x, y: spot.y, vx: 1.5 * d * me.s, vy: -9 * me.s, g: 26 * me.s, life: 480, size: 0.9, color: waxColor(me, d ? 'L' : 'W'), fade: 1 }); }
      one.look = two.look = 'center';
      await wait(900, g);
      // One of them is higher than the other. A shake, and it's right.
      for (let k = 0; k < 5; k++) { q.push = { x: k % 2 ? 1.2 : -1.2, y: 0 }; one.shut = two.shut = true; await wait(80, g); }
      q.push = { x: 0, y: 0 };
      at.a = at.b = null; q.more = 5; q.blobs.length = 5;
      q.eyes = 'face'; q.mouth = 'grin'; p.eyes = 'center';
      await wait(500, g);
      await drifting(g, q, 600);
    } finally {
      giveBack(q);
      if (isCurrent(g)) p.eyes = 'center';
    }
  },
};
