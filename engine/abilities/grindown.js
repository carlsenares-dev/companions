// The last thing to go is light enough to float.
import { animate, easeOut } from '../core.js';
import { letDown } from './letdown.js';
import { inPieces, goneBy, vanish, appear, GRIN } from './vanishing.js';

export default {
  label: 'Floating grin',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, tint = me.tint;
    let cat;
    const pieces = () => (cat ??= inPieces(me)).list[0];
    return letDown(spot, g, from, {
      opens: 520, sink: 15, sway: [12, 2100], tilt: 0.38,
      leave: g => vanish(g, pieces(), 540),
      frame({ open, swing, left }) {
        if (!open) return;
        const it = pieces();
        goneBy(it, open);
        it.off.grin.rot = me.rot;
        const low = -GRIN.y - GRIN.h / 2;
        it.off.grin.y = low * Math.max(0, 1 - left / 10) - 2 * swing * swing;
      },
      async lands(g) {
        if (!cat) return;
        const grin = pieces().off.grin, y = grin.y;
        grin.rot = 0;
        await animate(190, g, t => { grin.y = y * (1 - easeOut(t)); });
        await appear(g, pieces(), 650);
      },
      clean() { cat?.done(); if (cat && !me.tint) me.tint = tint; },
    });
  },
};
