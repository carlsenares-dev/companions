// Growing back what it lost, as axolotls really do: one of its feathery gills comes off, plop, and
// drifts down beside it. It looks at the gap, looks at you, shrugs ("Oh well!"), holds its breath...
// and a bud pops out and unfolds into a new gill, good as ever, with a sparkle. The old one it keeps:
// it sticks it on a friend's head as a flower if one is close by, else it waves it goodbye.
//
// Its design's looks "lost" (one gill missing) and "bud" (a small new one), and "gill" in its body:
// where that gill is ([col, row], its root), for the piece that falls.

import { may, wait, animate, chance, easeOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { whileHere } from './recipient.js';
import { crownOf, friendToDress, wearAWhile } from './wearawhile.js';

const NEAR = 60;                 // a friend this close gets the old gill as a flower (its pixels)
const WORN = 20000;              // ms the friend wears it
// The gill on its own, lying: its root on the left. In its own colors, so its skins color it.
const GILL = [[0, 0, '@g'], [1, 0, '@G'], [2, -1, '@o'], [2, 0, '@G'], [2, 1, '@o'], [3, 0, '@o']];
const UP = GILL.map(([c, r, t]) => [r, -c, t]);   // standing up, worn like a flower

export default {
  label: 'Grows back',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(240, g);
    const at = pointOf(me, me.design.body.gill);
    const gill = { kind: 'gill', owner: me, x: at.x, y: at.y, px: GILL, look: me.look, draw(now) { blit(this.px, this.x - s / 2, this.y - s / 2, s, now, this.look); } };
    try {
      // Plop, off it comes, and sails down like a petal.
      p.eyes = 'right';
      p.variant = 'lost';
      props.add(gill);
      fx.burst(at.x, at.y, s, ['#FFFFFF', me.look.color('@G', 0, 0, 0)], 5, 5, 10, 280);
      const y0 = gill.y, x0 = gill.x, ground = me.y - 1.5 * s;
      await animate(950, g, t => { gill.y = y0 + (ground - y0) * t; gill.x = x0 + (3 * t + 2.2 * Math.sin(t * 7)) * s; });
      p.eyes = 'down'; await wait(420, g);
      p.eyes = 'center'; await wait(360, g);
      pulse(me, 'squash');
      await say(g, 'Oh well!', 700);
      // It holds its breath, trembling, and out pops a new one.
      p.eyes = 'closed';
      me.rotAround = 'feet';
      await animate(520, g, t => { me.rot = 0.02 * Math.sin(t * 40); });
      me.rot = 0;
      p.variant = 'bud';
      fx.burst(at.x, at.y, s, ['#FFFFFF', '#FFF3B0'], 5, 5, 0, 260);
      await wait(260, g);
      p.variant = null;
      pulse(me, 'stretch');
      p.eyes = 'center';
      for (let k = 0; k < 3; k++) { fx.star(at.x + (k * 2 - 1) * s, at.y - (k - 1) * 2.5 * s, 420); await wait(90, g); }
      await wait(260, g);
      await keepsake(g, gill);
    } finally { props.delete(gill); me.rot = 0; if (p.variant === 'lost' || p.variant === 'bud') p.variant = null; p.eyes = 'center'; }
    await wait(200, g);
  },
};

// The old gill: a flower for a friend standing close by, or a last wave and it's gone.
async function keepsake(g, gill) {
  const me = g.me, p = me.pose, s = me.s, x0 = gill.x, y0 = gill.y;
  const friend = friendToDress(me, NEAR);
  if (!friend || !may(g, 'medium', [friend])) {
    p.armR = 'up';
    await animate(420, g, t => { gill.y = y0 - 5 * s * easeOut(t); });
    fx.burst(gill.x + 2 * s, gill.y, s, ['#FFFFFF', me.look.color('@G', 0, 0, 0), me.look.color('@o', 0, 0, 0)], 8, 7, 10, 420);
    p.armR = 'side';
    return;
  }
  // Up in an arc onto its head, where it stays a while, whatever the friend does.
  p.eyes = friend.x > me.x ? 'right' : 'left';
  const here = whileHere(friend);
  gill.px = UP;
  await animate(620, g, t => {
    const top = crownOf(friend);
    gill.x = x0 + (top.x - x0) * t; gill.y = y0 + (top.y - y0) * t - 40 * s * t * (1 - t);
  });
  if (!wearAWhile(me, friend, UP, WORN, me.look, here)) return;
  if (chance(0.8)) fx.heart(friend.x, crownOf(friend).y - 7 * s, s);
  p.eyes = 'closed';
  await wait(700, g);
}
