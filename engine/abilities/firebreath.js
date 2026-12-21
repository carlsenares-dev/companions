// A stream of breath from its mouth, a baby dragon's flames say, and where that mouth is. Not an
// ability itself: other moves breathe with it (toast.js, marshmallow.js). The breath comes out of
// the first of the design's "mouths" in the view it's in (its side view's own "mouths" when it's
// turned).

import { clockNow } from '../clock.js';
import { animate, rand, pick } from '../core.js';
import { pointOf } from '../companion.js';
import * as fx from '../particles.js';

// Its mouth on screen: the first of its "mouths" in the view it's in, or the front of its face.
export function mouthOf(me) {
  const b = me.design.body, side = me.view === 'side' && b.side, art = side ? b.side.art : b.art;
  const at = (side ? b.side.mouths : b.mouths)?.[0] || [side ? art[0].length - 1 : Math.floor(art[0].length / 2), Math.round(art.length * 0.6)];
  return pointOf(me, at);
}

// A stream of breath from its mouth at the pest for ms: puffs in `colors` pour out and spread a
// little on their way. The pest flashes in it from a third of the way on.
export async function breathe(g, mite, ms, colors) {
  const me = g.me, s = me.s;
  let next = 0;
  await animate(ms, g, t => {
    const now = clockNow();
    if (now < next) return;
    next = now + 22;
    const m = mouthOf(me), dir = me.face || 1;
    for (let i = 0; i < 5; i++) {
      const T = rand(0.22, 0.36), x = mite.x + rand(-3, 4) * s * dir, y = mite.y - rand(0, 5) * s;
      fx.emit({ kind: 'square', x: m.x, y: m.y + rand(-0.5, 0.5) * s, vx: (x - m.x) / T, vy: (y - m.y) / T + rand(-8, 8) * s,
        life: T * 1000 * rand(1, 1.25), size: rand(0.8, 1.7), color: pick(colors), shrink: true, fade: 0.95 });
    }
    if (t > 0.3) mite.hit = Math.floor(t * 16) % 2;              // it flashes in the stream
  });
  mite.hit = 0;
}
