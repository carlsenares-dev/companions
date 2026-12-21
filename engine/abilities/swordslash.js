// One swing of anything held in a block hand (a design's own item, gripped), its tip leaving a
// gleaming arc (the Leprechaun's shillelagh: shillelagh.js). Not an ability itself.

import { animate, lerp, easeInOut } from '../core.js';
import * as fx from '../particles.js';
import { holdAt, gripAngle, fist, along, itemPx, reachOf } from './weapons.js';

const GLEAM = ['#FFFFFF', '#FFF6C8', '#DDF4FF'];

// Its arm from (out0, a0) to (out1, a1) over ms (the arm turned out, what it holds pointing at a:
// see holdAt), the tip of `item` leaving a gleaming trail when `trail` is on.
export async function slash(g, item, [out0, a0], [out1, a1], ms, { trail = true, ease = easeInOut } = {}) {
  const me = g.me, s = me.s, len = reachOf(itemPx(me, item)) + 0.5;
  let last = null;
  await animate(ms, g, t => {
    const k = ease(t);
    holdAt(me, lerp(out0, out1, k), lerp(a0, a1, k));
    if (!trail || !me.rig) return;
    const tip = along(me, fist(me), gripAngle(me), len);
    if (last) for (let i = 0; i <= 2; i++) {
      const u = i / 2, x = lerp(last.x, tip.x, u), y = lerp(last.y, tip.y, u);
      fx.emit({ kind: 'square', x, y, life: 200, size: 0.7, color: GLEAM[i % GLEAM.length], shrink: true, fade: 0.9 });
    }
    last = tip;
  });
}
