// Flaring up: flames all over it for a moment, then it burns down again (Firefox waking: tailcurl.js).

import { clockNow } from '../clock.js';
import { animate, rand, pick } from '../core.js';
import * as fx from '../particles.js';

const FLAMES = ['#FFF3A0', '#FFD84A', '#FF9B1F', '#F05A12'];

// Flames over its whole body for ms, its idle animation (if it has one) running faster.
export async function flareUp(g, ms) {
  const me = g.me, p = me.pose;
  let next = 0;
  try {
    await animate(ms, g, t => {
      const now = clockNow(), b = me.bbox, s = me.s;
      p.pace = 1 + 2 * Math.sin(t * Math.PI);                // whirls up, then calms
      if (!b || now < next) return;
      next = now + 22;
      for (let i = 0; i < 2; i++) {
        fx.emit({ kind: 'square', x: rand(b.l + s, b.r - s), y: rand(b.t + (b.b - b.t) * 0.2, b.b), vx: rand(-1, 1) * s, vy: -rand(8, 16) * s,
          life: rand(220, 420), size: rand(0.7, 1.3), color: pick(FLAMES), shrink: true, fade: 1 });
      }
    });
  } finally { p.pace = 1; }
}
