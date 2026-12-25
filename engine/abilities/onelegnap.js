// Sleeping on one leg with its head tucked in, the way birds do (Duo): it turns side-on, fluffs
// up its feathers with a shake, draws one leg up into them (its side view's look "oneleg") and
// turns its head round to tuck it into the feathers on its back ("tucked", which draws its folded
// wing too). Asleep it breathes slowly and sways a little on its one leg. Waking, it pulls its head
// out, puts its foot down and shakes out its feathers.
//
// Both looks are as tall as its side view, the leg they stand on in their last row: it sleeps with
// no legs of its own (the shape "sideLie"), a row lower than standing.

import { wait, animate, chance } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { looseFeather } from './owlflight.js';

const SWAY = 0.035;              // how far it sways on its one leg asleep (radians)

// A shake of its feathers: a quick shiver side to side, and now and then a feather comes loose.
export async function ruffle(g) {
  const me = g.me;
  me.rotAround = 'feet';
  await animate(420, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 6) * (1 - t); });
  me.rot = 0;
  if (chance(0.5)) looseFeather(me, me.x - me.face * 2 * me.s, me.y - me.shape.bh * 0.6 * me.s);
}

export default {
  label: 'Sleeps on one leg',
  sleep: {
    // Its z's rise from where its head is tucked in.
    zeds: me => { const at = pointOf(me, [4, (me.design.body.side.variants.tucked.head?.top ?? 2) + 1]); return { x: at.x + me.face * me.s, y: at.y - 2 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      Object.assign(p, { armL: 'side', armR: 'side' });           // (its wings down after the stretch)
      setShape(me, 'side', 'side', me.view === 'side' ? me.face : chance(0.5) ? 1 : -1);
      await wait(250, g);
      await ruffle(g);
      setShape(me, 'sideLie', 'side');
      p.variant = 'oneleg';
      await wait(500, g);
      Object.assign(p, { variant: 'tucked', armR: 'none' });
      await wait(300, g);
    },
    sleeping(me, now) {
      me.rot = SWAY * Math.sin(now / 2300);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      me.rot = 0;
      Object.assign(p, { variant: 'oneleg', armR: 'side' });
      await wait(400, g);
      p.variant = null;
      setShape(me, 'side', 'side');
      await wait(150, g);
      await ruffle(g);
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
