// Flowers bloom where she walks (Persephone): she walks in profile like the others, and every few
// steps a little flower comes up behind her heel, opens, and a little later wilts back into the
// ground. Spring's narcissus and crocus, or in winter the pale asphodel of the underworld (her
// outfit's blooms, blossoms.js). Not on a line of text (canBloom).
// A design walks this way with "walk": "bloomwalk" in its moves.

import { rand } from '../core.js';
import { walkOn } from '../travel.js';
import { props } from '../stage.js';
import { meadow, canBloom } from './blossoms.js';

const EVERY = 5;              // a flower every this many of her pixels walked
const BEHIND = 3;             // how far behind her middle it comes up, her pixels

export default {
  label: 'Flowers bloom where she walks',
  async walk(ledge, toX, g, opts = {}) {
    const me = g.me, q = ledge.geom();
    if (!q || !canBloom(ledge)) return walkOn(ledge, toX, g, { ...opts, style: 'profile' });
    const flowers = meadow(me);
    let last = me.x;
    // (Every frame while she walks: a flower each time she's gone far enough.)
    const steps = { kind: 'steps', owner: me, alpha: 1, draw() {
      const s = me.s, dir = Math.sign(me.x - last), geo = ledge.geom();
      if (!geo || me.jump || Math.abs(me.x - last) < EVERY * s) return;
      last = me.x;
      flowers.plant(me.x - dir * BEHIND * s, geo.y, { ledge, grow: 260, life: rand(1600, 2400), wilt: 700 });
    } };
    props.add(steps);
    try {
      return await walkOn(ledge, toX, g, { ...opts, style: 'profile' });
    } finally {
      props.delete(steps);
      flowers.done = true;                   // (it goes once the last has wilted)
    }
  },
};
