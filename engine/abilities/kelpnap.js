// Sleeping like a sea otter: a little pond wells up where it is (pond.js), it hops in, floats on its
// back and wraps a strand of kelp round itself so it won't drift off (its design's "kelp" look),
// paws on its chest, and sleeps there, bobbing gently on the water. Waking, it unwraps, climbs out
// and shakes itself dry, and the pond drains away. With no room for a pond it lies on its back
// where it is, wrapped in its kelp all the same.

import { wait } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { pawsOf } from './pebble.js';
import { pond, pondRoom, walkOver, rise, sink, waterOf, shakeDry, LOOKS } from './pond.js';
import { onBack, floatIn, floatOut, bobbing } from './backfloat.js';
import { headTop } from './ontop.js';

const R = 14;                         // its pond's size (its pixels either side of the middle)
const KELP = ['#4E8F3A', '#6DAE45', '#3B6E2C'];
const naps = new WeakMap();           // the pond it sleeps in and the height it floats at

// Bits of kelp flying off its middle as it wraps or unwraps.
function kelpBits(me) {
  const q = pawsOf(me);
  fx.burst(q.x, q.y, me.s, KELP, 8, 7, 30, 380);
}

export default {
  label: 'Sleeps wrapped in kelp',
  sleep: {
    // The z's rise from its head, up at its front end.
    zeds: me => { const q = headTop(me); return { x: q.x, y: q.y - me.s }; },
    async fallAsleep(g) {
      const me = g.me, face = me.view === 'side' ? me.face : 1;
      const room = me.anchor?.rest === 'stand' ? pondRoom(me, R) : null;
      let prop = null;
      if (room && await walkOver(g, room.ledge, room.x)) {
        setShape(me, 'normal', 'front');
        snapShape(me);
        prop = pond(me, room.ledge, me.x, { r: R, look: 'pond' });
        await rise(g, prop);
      }
      const h = await floatIn(g, prop, face);
      await wait(400, g);
      onBack(me, me.face, 'kelp');
      kelpBits(me);
      naps.set(me, { prop, h });
    },
    // It bobs gently on the water as it sleeps.
    sleeping(me, now) { const n = naps.get(me); if (n?.prop) bobbing(me, n.h, now); },
    async wakeUp(g) {
      const me = g.me, n = naps.get(me) || {};
      naps.delete(me);
      onBack(me, me.face, 'float');
      kelpBits(me);
      await wait(400, g);
      await floatOut(g, props.has(n.prop) ? n.prop : null);
      if (n.prop) {
        const water = waterOf(n.prop);
        await shakeDry(g, water);
        await sink(g, n.prop);
      } else await shakeDry(g, LOOKS.pond.water);
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
