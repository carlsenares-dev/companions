// Curling up to sleep, like a cat or a fox: it turns side-on and curls up into a ball (its
// design's "curl" side view: a drawing of its own, on the ground). Like a cat on its owner's bed,
// it may first pull out a bed and curl up on top of the blanket ("Sleeps in a bed" in its
// settings; a design that shouldn't starts with it off: "does": { "bed": false }). Waking, it
// uncurls, hops off and folds the bed away.

import { env, wait, chance } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { unfold, fold, furnitureLedge, toFloorWithRoom } from '../acts.js';
import { travelTo } from '../travel.js';
import { FLOOR, floorY } from '../world.js';
import { BED } from '../props.js';
import { can } from '../catalog.js';
import * as fx from '../particles.js';

const ON_BLANKET = -5;           // the blanket's top row: it lies on it, not under it

// Down into its ball, facing `face`.
async function curl(g, face) {
  const me = g.me, p = me.pose, art = me.design.body.side.variants.curl.art;
  setShape(me, 'side', 'side', face);
  await wait(300, g);
  Object.assign(p, { variant: 'curl', sit: false, legs: 'none', armL: 'none', armR: 'none', eyes: 'closed' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);
  fx.puff(me.x, me.y - 2 * me.s, me.s);
  await wait(300, g);
}

// Onto a bed it pulls out on the floor; false if there's no room for one.
async function onBed(g) {
  const me = g.me, s = env.S;
  const at = await toFloorWithRoom(g, 2 * BED.halfWidth);
  if (!at) return false;
  await unfold(g, 'bed', { kind: 'bed', redraw: 'still', owner: me, x: at.x, y: floorY(), s, reveal: 0, dir: at.dir, breathIn: false }, 14);
  await travelTo({ ledge: furnitureLedge(me, 'bed', ON_BLANKET), dx: 0, rest: 'stand' }, g, 'hop');
  return true;
}

export default {
  label: 'Curls up to sleep',
  bed: true,
  sleep: {
    zeds: me => ({ x: me.x + me.face * 3 * me.s, y: me.y - (me.shape.bh + 1) * me.s }),
    // bed: true when asked for the bed (a Show me), whatever its switch says; 'maybe': its own choice.
    async fallAsleep(g, { bed = 'maybe' } = {}) {
      const me = g.me;
      if (!me.design.body.side?.variants?.curl) return;
      if (bed === true || (bed === 'maybe' && can(me, 'bed') && chance(0.5))) await onBed(g);
      await curl(g, chance(0.5) ? 1 : -1);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s;
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      setShape(me, 'side', 'side', me.face);
      snapShape(me);
      await wait(250, g);
      if (me.bed && me.anchor?.ledge.kind === 'bed') {
        await travelTo({ ledge: FLOOR, dx: me.bed.x - me.bed.dir * 18 * s, rest: 'stand' }, g, 'hop');
        await fold(g, 'bed', 14);
      }
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
