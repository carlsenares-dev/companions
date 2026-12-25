// Napping in a sunbeam, as cats do (Bastet, daughter of the sun): a warm shaft of sunlight slants
// down onto her spot, dust glinting in it. She basks in it a moment with her eyes shut, turns round
// once the way cats do before they lie down, kneads her spot, and curls up in the warm light. Waking,
// she uncurls into a long stretch, front paws out and rump up, and the sunbeam fades.

import { wait, animate, chance } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { strike, onFeet } from './catposes.js';
import { sunbeam } from './sunlight.js';

const beams = new WeakMap();      // her sunbeam while she naps in it

export default {
  label: 'Naps in a sunbeam',
  sleep: {
    zeds: me => ({ x: me.x + me.face * 6 * me.s, y: me.y - 9 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
      // The sunbeam falls on her spot.
      const beam = sunbeam(me, () => ({ x: me.x, y: me.y }), { w: 24 });
      beams.set(me, beam);
      onFeet(me, face);
      p.eyes = 'up';
      await animate(500, g, t => { beam.alpha = t; });
      // She basks in it, eyes shut...
      p.eyes = 'closed';
      await wait(400, g);
      p.eyes = 'center';
      // ...turns round once, as cats do before they lie down...
      setShape(me, 'side', 'side', -face);
      await wait(300, g);
      setShape(me, 'side', 'side', face);
      await wait(300, g);
      // ...kneads her spot a little...
      strike(me, 'sit', face);
      p.eyes = 'closed';
      for (let k = 0; k < 4; k++) { p.variant = ['knead', 'sit', 'knead2', 'sit'][k]; await wait(170, g); }
      // ...and curls up in the warm light.
      strike(me, 'curl', face);
      await wait(200, g);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, beam = beams.get(me);
      beams.delete(me);
      // A long stretch, front paws out, rump up...
      strike(me, 'stretch', me.face);
      p.eyes = 'closed';
      await wait(900, g);
      // ...and the sunbeam fades.
      onFeet(me, me.face);
      p.eyes = 'center';
      if (beam) {
        await animate(600, g, t => { beam.alpha = 1 - t; });
        props.delete(beam);
      }
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
