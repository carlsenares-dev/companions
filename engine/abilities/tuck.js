// Tucking in to sleep, like a crab hunkering down (Ferris): its claws come down, its legs fold
// in and it settles onto the ground, its claws tucked in front of it (its design's "tucked" look,
// drawn at its own size), eyes shut. Waking, it rises back onto its legs and its claws go up
// again. Without a "tucked" look it just settles down, its arms and legs out of sight.

import { wait, animate, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';

const DOWN = 0.35;               // how far the claws come down before they tuck in (radians out from hanging)

export default {
  label: 'Tucks in to sleep',
  sleep: {
    // Its z's rise from the top of its shell.
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (me.shape.bh + me.shape.leg) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, arms = me.design.body.arms, art = me.design.body.variants?.tucked?.art;
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // The claws come down from where they rest.
      const rest = typeof arms?.rest === 'number' ? arms.rest : 0;
      if (arms) await animate(450, g, t => { p.armL = p.armR = rest + (DOWN - rest) * easeInOut(t); });
      // Legs in, down onto the ground, claws tucked in front.
      Object.assign(p, { sit: false, legs: 'none', armL: 'none', armR: 'none', variant: art ? 'tucked' : null });
      me.target = art ? { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face } : { ...me.shapes.normal, leg: 0, view: 'front', face: me.face };
      snapShape(me);
      await wait(300, g);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      Object.assign(p, { variant: null, legs: 'stand', armL: DOWN, armR: DOWN });
      me.target = { ...me.shapes.normal, leg: 0, view: 'front', face: me.face };
      snapShape(me);
      setShape(me, 'normal', 'front');                    // back up onto its legs
      await wait(200, g);
      const arms = me.design.body.arms, rest = typeof arms?.rest === 'number' ? arms.rest : 0;
      await animate(350, g, t => { p.armL = p.armR = DOWN + (rest - DOWN) * easeInOut(t); });
      p.armL = p.armR = 'side';
    },
  },
};
