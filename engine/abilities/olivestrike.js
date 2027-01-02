// The olive tree as a weapon: side-on, she drives her spear into the ground, and a line of light
// runs through the earth to the pest. The ground bursts open under it and an olive tree shoots up
// out of it, flinging it high into the air; it comes tumbling down and is done for. The tree stands
// a moment, then its leaves drift down and it's gone, and she pulls her spear out of the ground.
//
// The tree is the one from olivetree.js. It needs block arms and a spear among its own items
// (weapons.js).

import { wait, animate, lerp, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { plantSpear, pullSpear, pinned } from './weapons.js';
import { upTo } from './heavyblow.js';
import { starlightOf, mote } from './starlight.js';
import { oliveTree, grow, fade, LEAVES } from './olivetree.js';

const DIRT = ['#8C7B6B', '#6E5F51', '#A89584', '#C4B9AA'];

// Flung up out of the crown and away, tumbling, and done for where it comes down.
async function tossed(g, mite, dir, ground) {
  const s = mite.s, x0 = mite.x, y0 = mite.y, far = 14 * s, high = upTo(mite, 26) * s;
  mite.ledge = null;
  await animate(900, g, t => {
    mite.x = x0 + dir * far * t;
    mite.y = lerp(y0, ground(), t) - high * 4 * t * (1 - t);
    mite.face = Math.floor(t * 12) % 2 ? 1 : -1;
    mite.hit = t < 0.2 ? 1 : 0;
  });
  killMite(mite);
}

export default {
  label: 'Olive tree',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = starlightOf(me);
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    let tree = null, stuck = null, flight = null;
    try {
      // Her spear into the ground...
      p.eyes = dir > 0 ? 'right' : 'left';
      stuck = await plantSpear(g, dir * 7);
      pulse(me, 'sideSquash');
      // ...and light runs through the earth to the pest.
      const from = { x: me.x + dir * 7 * s, y: me.y }, at = pinned(mite, mite.x);
      await animate(380, g, t => { const q = at(); for (let k = 0; k < 2; k++) mote(me, lerp(from.x, q.x, t) + rand(-1, 1) * s, lerp(from.y, q.y, t) - 0.5 * s, light); });
      // The ground bursts open under it, and up shoots an olive tree.
      const q = at();
      fx.burst(q.x, q.y, s, DIRT, 12, 12, 60, 460);
      tree = oliveTree(me, at);
      tree.stage = 2;
      mite.hit = 1;
      flight = tossed(g, mite, dir, () => at().y);                // (the ground where it stood: off it, it has none)
      flight.catch(() => {});                                   // (cut short, it stops with the rest)
      await grow(g, tree, undefined, 90, light);
      fx.burst(q.x, q.y - 12 * s, s, LEAVES, 12, 12, 20, 420);
      await flight; flight = null;
      // The tree stands a moment, then it's gone, and she takes up her spear.
      await wait(450, g);
      await fade(g, tree, 700); tree = null;
      await pullSpear(g, stuck); stuck = null;
    } finally {
      if (tree) props.delete(tree);
      if (stuck) props.delete(stuck);
      Object.assign(p, { grip: null, armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
