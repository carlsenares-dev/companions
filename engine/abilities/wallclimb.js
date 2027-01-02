// Climbing up the side of a window, a snail's way: slowly. It glides to the foot of the wall and up
// it, its foot rippling and its belly to the wall, leaving its sparkly trail up the wall (trail.js),
// and over the top. Going down (or across) it lets itself down from the edge on a silvery thread, as
// some snails really do. The climb itself is climb.js's, at a snail's pace: only up a
// real window side that shows. Where there's none, it rides its leaf on the breeze (leafboat.js).

import { may } from '../core.js';
import climb from './climb.js';
import leafboat from './leafboat.js';
import { can } from '../catalog.js';
import { spotPoint } from '../companion.js';
import { rippleLook, tailEnd } from './glide.js';
import { leave } from './trail.js';

const SPEED = 8;                     // up the wall, its pixels a second (a little quicker than it glides)
const DROP = 11;                     // ... and paying out its thread
const SILK = '#C5D1E4';              // silvery
const SHADE = '#8592AD';             // its darker strand, so the thread shows on a light window too

// Where its tail end touches the wall it climbs: the tail end of its foot, turned with it around
// its middle (as climb.js turns it).
function onWall(me) {
  const s = me.s, cy = me.y - (me.shape.leg + me.shape.bh / 2) * s;
  const dx = tailEnd(me) - me.x, dy = me.y - cy, cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return { x: me.x + dx * cos - dy * sin, y: cy + dx * sin + dy * cos, up: Math.abs(sin) > 0.7 };
}

export default {
  label: 'Climbs walls',
  size: 'medium',
  withoutWall: 'leafboat',
  goes: climb.goes,
  async travel(spot, g, from) {
    const me = g.me;
    if (!spotPoint(me, spot)) return;
    try {
      await climb.travel(spot, g, from, { speed: SPEED, drop: DROP, silk: SILK, shade: SHADE,
        quiet: () => !may(g, 'big'),
        otherwise: can(me, 'leafboat') ? leafboat.travel : undefined,
        onFrame: (where, ledge) => {
          me.pose.variant = rippleLook(me);
          if (where !== 'wall') return;
          const q = onWall(me);
          leave(me, ledge, q.x, q.y, { up: q.up });            // (it stays with that window as it moves)
        } });
    } finally { me.pose.variant = null; }
  },
};
