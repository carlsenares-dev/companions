// Sleeping like a bat: it flies up under something close by (a title bar, a line of text, a
// window's bottom: hang.js), turns over, takes hold with its feet and wraps itself in its wings,
// hanging upside down, swaying a little as it breathes. Waking up, it unwraps, stretches, lets
// go and flutters down to somewhere near. With nowhere to hang (or flying switched off) it sleeps
// as a bat wrapped in its wings where it is.
//
// The design draws it wrapped in its wings as its "wrap" look (turned over for hanging).

import { wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { chooseSpot, spots } from '../acts.js';
import { can } from '../catalog.js';
import { shift } from './shapeshift.js';
import { hangSpot, turnDown } from './hang.js';

export const hanging = me => me.anchor?.rest === 'hang';
const length = me => (me.shape.bh + me.shape.leg) * me.s;

// A spot to hang from near it, if it flies there as a bat.
export const roostNear = (me, within) => (can(me, 'batflight') ? hangSpot(me, { near: { x: me.x, y: me.y - 30 * me.s }, within }) : null);

// Up there: it flies up under the spot and turns over to hang from it.
export const flyUp = (g, spot) => travelTo(spot, g, 'batflight');

// Hanging, it lets go (turning upright) and flutters down to `to`, else to the nearest place to be.
export async function flyDown(g, to = null) {
  const me = g.me;
  if (!hanging(me)) return;
  await turnDown(g);
  to ||= chooseSpot(me, { near: { x: me.x, y: me.y } }) || spots.far(me);
  if (to) await travelTo(to, g, can(me, 'flitter') ? 'flitter' : undefined);
}

export default {
  label: 'Sleeps hanging upside down',
  hangs: true,                                  // (the gallery gives it something to hang from)
  sleep: {
    async fallAsleep(g) {
      const me = g.me, spot = roostNear(me);
      if (spot) await flyUp(g, spot);
      else await shift(g, null);
      me.pose.variant = 'wrap';
      pulse(me, 'squash');
      await wait(300, g);
    },
    // Hanging, it sways a little with its breathing.
    sleeping(me, now) { if (hanging(me)) me.rot = Math.PI + Math.sin(now / 1300) * 0.06; },
    // Hanging, its z's rise from beside its head (at the bottom).
    zeds: me => (hanging(me) ? { x: me.x + 5 * me.s, y: me.y + length(me) - 4 * me.s } : null),
    async wakeUp(g) {
      const me = g.me;
      me.pose.variant = null;
      if (hanging(me)) me.rot = Math.PI;
      pulse(me, 'stretch');
      await wait(450, g);
      await flyDown(g);
      setShape(me, 'normal', 'front');
    },
  },
};
