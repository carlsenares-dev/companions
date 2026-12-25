// His own ways through the house (Heinzel), to somewhere far: he pulls his cap down over himself until
// there's only the cap, it turns on the spot like a screw and is gone into the ground. Over there a cap
// comes up out of the ground. It lifts, two eyes look round whether anybody saw, and he's there.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, rand } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { goalOrShow } from '../travel.js';
import * as fx from '../particles.js';
import { under, sunkBy, goUnder, peek, comeUp, UNDER } from './capgone.js';

const CAP = 6;                   // rows of his cap
const EARTH = ['#8A5A32', '#6A4122', '#B98A5A'];

function crumbs(me, n) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - s, vx: rand(-9, 9) * s, vy: -rand(4, 12) * s, g: 50 * s, life: rand(260, 460), size: rand(0.5, 0.9), color: EARTH[i % 3], fade: 1 });
}
// Turning like a screw: its drawing flips from side to side as it goes in or out.
async function screw(g, from, to, ms) {
  const me = g.me;
  let next = 0;
  await animate(ms, g, t => {
    sunkBy(me, Math.round(from + (to - from) * t));
    me.rot = 0.13 * Math.sin(t * Math.PI * 7);
    if (clockNow() > next) { next = clockNow() + 70; crumbs(me, 2); }
  });
  me.rot = 0;
}

export default {
  label: 'Goes through the ground under his cap',
  async travel(spot, g) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dist = Math.hypot(end.x - me.x, end.y - me.y), far = clamp(dist / (260 * me.s), 0.25, 0.8) * 1000;
    try {
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'closed';
      await goUnder(g, 260);
      await wait(90, g);
      await screw(g, UNDER, UNDER + CAP, 330);
      me.alpha = 0;
      await animate(far, g, () => { goalOrShow(me, spot); });
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
      under(me);
      sunkBy(me, UNDER + CAP);
      me.alpha = 1;
      await screw(g, UNDER + CAP, UNDER, 330);
      await peek(g, ['left', 'right'], 260);
      await comeUp(g);
    } finally { me.sink = 0; me.rot = 0; me.alpha = 1; }
    me.pose.eyes = 'center';
    await wait(100, g);
  },
};
