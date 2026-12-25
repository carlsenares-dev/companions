// Flowers bloom where she walks (Persephone): she walks in profile like the others (one without
// legs waddles), and every few steps a little flower comes up behind her heel, opens, and a little later wilts back into the
// ground. Spring's narcissus and crocus, or in winter the pale asphodel of the underworld (her
// outfit's blooms, blossoms.js). Not on a line of text (canBloom).
// A design walks this way with "walk": "bloomwalk" in its moves.

import { rand } from '../core.js';
import { walkOn } from '../travel.js';
import { props } from '../stage.js';
import { meadow, canBloom } from './blossoms.js';
import waddle from './waddle.js';

const EVERY = 5;              // a flower every this many of her pixels walked
const BEHIND = 3;             // how far behind her middle it comes up at least, her pixels (further for a wide one)

export default {
  label: 'Leaves flowers behind',
  async walk(ledge, toX, g, opts = {}) {
    const me = g.me, q = ledge.geom(), legless = me.design.body.legs?.style === 'none';
    const go = () => (legless ? waddle.walk(ledge, toX, g, opts) : walkOn(ledge, toX, g, { ...opts, style: 'profile' }));
    if (!q || !canBloom(ledge)) return go();
    const flowers = meadow(me);
    const behind = Math.max(BEHIND, me.shapes.side.bw / 2 - 3.5);
    let last = me.x;
    // (Every frame while she walks: a flower each time she's gone far enough.)
    const steps = { kind: 'steps', owner: me, alpha: 1, draw() {
      const s = me.s, dir = Math.sign(me.x - last), geo = ledge.geom();
      if (!geo || me.jump || Math.abs(me.x - last) < EVERY * s) return;
      last = me.x;
      flowers.plant(me.x - dir * behind * s, geo.y, { ledge, grow: 260, life: rand(1600, 2400), wilt: 700 });
    } };
    props.add(steps);
    try {
      return await go();
    } finally {
      props.delete(steps);
      flowers.done = true;                   // (it goes once the last has wilted)
    }
  },
};
