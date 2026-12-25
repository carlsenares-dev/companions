// A nap while her owl keeps watch: owls are awake at night. She drives her spear into the ground
// beside her and sits down, her shield in her lap, and her owl flies in and perches on the spear's
// tip. While she sleeps it stands guard: it blinks, looks this way and that, and now and then turns
// its head right round. Waking her, it shakes out its feathers and flies off, and she gets up and
// takes her spear.
//
// It needs a spear among its own items (weapons.js); the owl is hers (owl.js).

import { clockNow } from '../clock.js';
import { wait, rand } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { plantSpear, pullSpear, itemPx, weaponOf, reachOf, along } from './weapons.js';
import { owlProp, flyOwl, molt } from './owl.js';

const SPEAR_AT = 9;          // where her spear goes, from her middle (her pixels): her right hand's side
// Its watch, a look at a time: [look, which way it faces, ms].
const WATCH = [['perch', 1, 1600], ['blink', 1, 150], ['perch', -1, 1400], ['perch', 1, 900], ['turned', 1, 1200], ['perch', 1, 700], ['blink', 1, 150], ['perch', -1, 1500]];

// The tip of her spear stuck in the ground, where the owl perches.
const tipOf = (me, stuck) => {
  const q = along(me, stuck, stuck.angle, reachOf(itemPx(me, weaponOf(me))));
  return { x: q.x, y: q.y + 1.5 * me.s };
};

export default {
  label: 'Naps while her owl keeps watch',
  sleep: {
    // Her z's rise from her helmet, on the side away from the owl.
    zeds: me => ({ x: me.x - 4 * me.s, y: me.y - (me.shape.bh + me.shape.leg - 3) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;                                           // (from leaning on a wall: upright)
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const stuck = await plantSpear(g, SPEAR_AT);
      // Her owl comes flying in to the tip of her spear while she sits down beside it.
      const owl = stuck && owlProp(me, { x: me.x + 70 * s, y: me.y - 80 * s, dir: -1 });
      me.napGear = { stuck, owl, t0: clockNow(), step: 0 };
      const flight = owl && flyOwl(g, owl, () => tipOf(me, stuck), 1100, { lift: -10, land: true });
      flight?.catch(() => {});                                // (cut short, it stops with the rest)
      Object.assign(p, { sit: false, legs: 'none', armR: 'side', eyes: 'right' });
      me.target = { ...me.shapes.normal, leg: 0, view: 'front', face: me.face };
      await wait(240, g);
      snapShape(me);
      if (owl) {
        await flight;
        Object.assign(owl, tipOf(me, stuck), { look: 'ruffle', dir: -1 });
        molt(owl, 2);
        await wait(260, g);
        owl.look = 'perch';
        me.napGear.t0 = clockNow();
      }
      p.eyes = 'closed';
      await wait(200, g);
    },
    // Its watch, a look at a time.
    sleeping(me, now) {
      const gear = me.napGear, owl = gear?.owl;
      if (!owl) return;
      const [look, dir, ms] = WATCH[gear.step % WATCH.length];
      Object.assign(owl, { look, dir }, tipOf(me, gear.stuck));
      if (now - gear.t0 > ms) { gear.step++; gear.t0 = now; }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, { stuck, owl } = me.napGear || {};
      try {
        if (owl) {
          // It shakes out its feathers, and off it flies.
          Object.assign(owl, { look: 'ruffle', dir: -1 });
          molt(owl, 3);
          await wait(300, g);
          p.eyes = 'right';
          await flyOwl(g, owl, { x: owl.x + rand(50, 70) * s, y: owl.y - 70 * s }, 1100, { lift: 4, fn: t => { owl.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; } });
        }
      } finally { if (owl) props.delete(owl); }
      // Up she gets, and takes her spear.
      Object.assign(p, { legs: 'stand', armR: 'side', eyes: 'center' });
      setShape(me, 'normal', 'front');
      await wait(260, g);
      await pullSpear(g, stuck);
      me.napGear = null;
    },
  },
};
