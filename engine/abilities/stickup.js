// Sticking itself up under something, where nobody else can hang the right way up (Memo): now and
// then, with a window's bottom edge or a title bar close above it (the world's undersides: hang.js),
// it folds itself into a paper plane, glides up to just under it, unfolds and sticks its top there,
// hanging by its sticky strip like a note stuck under a shelf. It sways a little, looks about, its
// corner flutters now and then; then it peels off, corner first, and flutters down. If what it hangs
// under moves, it lets go (the runtime). With nothing to stick under (a website), it looks up a while.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, chance, pick } from '../core.js';
import { spotPoint, fits } from '../companion.js';
import { arrive, baseOf } from '../travel.js';
import { surfaceBelow } from '../world.js';
import { standHere, lookAround } from '../acts.js';
import * as fx from '../particles.js';
import { hangSpot } from './hang.js';
import foldplane from './foldplane.js';
import { flutterTo, paperDust } from './paperfall.js';

const REACH = 120;               // how far away (its pixels) something to stick under may be
const SWAY = 0.05;               // how far it sways, hanging (radians)

// Just below a hang spot, its top at the edge: where its feet go as it flies up there.
const under = (me, spot) => ({ ledge: { id: `under:${spot.ledge.id}`, kind: 'air', ownerId: spot.ledge.ownerId, weight: 0,
  geom: () => { const q = spot.ledge.geom(); return q && { x1: q.x1, x2: q.x2, y: q.y + me.shapes.normal.bh * me.s, s: q.s }; } }, dx: spot.dx, rest: 'stand' });

// Hanging by its top from a hang spot (rest 'hang', so the runtime lets go when it moves): upright,
// drawn its height below the spot.
function hangFrom(me, spot) {
  arrive(me, spot);
  Object.assign(me, { rot: 0, rotAround: 'top', jump: -me.shape.bh * me.s });
}

// Something close above to stick under, or null.
function above(me) {
  const s = me.s, tall = (me.shapes.normal.bh + 4) * s, side = chance(0.5) ? 1 : -1;
  for (let k = 0; k < 4; k++) {
    const spot = hangSpot(me, { near: { x: me.x + side * 25 * s, y: me.y - 40 * s }, within: REACH * s }), pt = spot && spotPoint(me, spot);
    if (!pt) return null;
    if (pt.y < me.y - tall) return spot;
  }
  return null;
}

export default {
  label: 'Sticks itself up under things',
  hangs: true,                                  // (the gallery gives it something to hang from)
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const spot = above(me);
    if (!spot) { p.eyes = 'up'; await wait(900, g); await lookAround(g); return; }
    // Up as a paper plane, to just under it.
    const from = baseOf(me.anchor);
    me.anchor = null; me.moving = true; me.dest = null;
    await foldplane.travel(under(me, spot), g, from, { over: 0 });
    if (spotPoint(me, spot)) {
      hangFrom(me, spot);
      fx.burst(me.x, me.y, s, paperDust(me), 5, 3, 0, 240);
      // Hanging a while, swaying a little, looking about.
      const t0 = clockNow(), sway = ms => animate(ms, g, () => { me.rot = SWAY * Math.sin((clockNow() - t0) / 650); });
      try {
        for (const e of ['left', 'center', 'right', 'down', 'center']) {
          p.eyes = e;
          if (chance(0.35)) p.variant = pick(['lift1', 'lift2']);
          await sway(chance(0.5) ? 900 : 1200);
          p.variant = null;
        }
        // It peels off, corner first...
        p.variant = 'lift2';
        p.eyes = 'down';
        await sway(350);
      } finally { me.rot = 0; p.variant = null; }
      const at = spotPoint(me, spot) || { x: me.x, y: me.y };
      Object.assign(me, { anchor: null, moving: true, x: at.x, y: at.y + me.shape.bh * s, jump: 0, rot: 0, rotAround: 'feet' });
    }
    // ...and down it flutters.
    const below = surfaceBelow(me.x, me.y + 1, undefined, undefined, l => fits(me, l)), q = below.g;
    const land = { ledge: below.ledge, dx: clamp(me.x, q.x1 + 7 * s, Math.max(q.x1 + 7 * s, q.x2 - 7 * s)) - q.x1, rest: 'stand' };
    await flutterTo(land, g);
    if (spotPoint(me, land)) arrive(me, land);
    p.eyes = 'center';
  },
};
