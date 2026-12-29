// Peekaboo (Mallow): it glances about, then ducks down behind the edge it's on (a window's top,
// the floor's edge) until it's gone. A moment later it peeks back over the edge, just its eyes,
// looking this way and that, ducks again, and pops up a little further along, arms up, with a
// happy wiggle. (It sinks behind the edge as if it were digging in: drawn lower, cut off at the
// surface.)

import { wait, animate, rand, chance, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, insideMargin } from '../companion.js';
import { standHere } from '../acts.js';
import { FLOOR, castleLeft, restsOnFloor, visibleOn } from '../world.js';
import * as fx from '../particles.js';

const GONE = 1.15;               // sunk this far, nothing of it shows (its bob neither)
const EYES = 0.5;                // sunk this far, only its head shows, down to its eyes

const sinkTo = (g, to, ms, ease = easeInOut) => { const me = g.me, from = me.sink; return animate(ms, g, t => { me.sink = from + (to - from) * ease(t); }); };

// While it's out of sight it moves along its surface a little, where there's room and it shows.
function moveAlong(me) {
  const a = me.anchor, geo = a?.ledge.geom();
  if (!geo || a.rest !== 'stand') return;
  const s = me.s, half = insideMargin(me, s), lo = geo.x1 + half, hi = (a.ledge === FLOOR ? Math.min(geo.x2, castleLeft()) : geo.x2) - half;
  if (hi <= lo) return;
  const x = clamp(me.x + (chance(0.5) ? 1 : -1) * rand(8, 16) * s, lo, hi);
  if (!visibleOn(a.ledge, x, geo.y, s) || (a.ledge === FLOOR && !restsOnFloor(x - half, x + half))) return;
  me.anchor = { ...a, dx: x - geo.x1 };
  me.x = x;
}

export default {
  label: 'Hide and peek',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      // Is anyone looking? Down it goes, behind the edge.
      for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(380, g); }
      await sinkTo(g, GONE, 520);
      moveAlong(me);
      await wait(rand(800, 1400), g);
      // Up to its eyes: this way, that way.
      await sinkTo(g, EYES, 700, easeOut);
      for (const e of chance(0.5) ? ['left', 'right'] : ['right', 'left']) { p.eyes = e; await wait(rand(500, 800), g); }
      p.eyes = 'center';
      await wait(350, g);
      // Down again, quick, and along a little more.
      await sinkTo(g, GONE, 220);
      moveAlong(me);
      await wait(rand(500, 900), g);
      // Peekaboo! Up it pops, arms up, eyes shut with glee.
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
      await sinkTo(g, 0, 260, easeOut);
      pulse(me, 'stretch');
      fx.star(me.x - 7 * s, me.y - 13 * s, 420); fx.star(me.x + 7 * s, me.y - 11 * s, 380);
      await animate(600, g, t => { me.rot = Math.sin(t * Math.PI * 4) * 0.08 * (1 - t); });
    } finally {
      Object.assign(me, { sink: 0, rot: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    await wait(300, g);
  },
};
