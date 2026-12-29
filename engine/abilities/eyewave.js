// With this many eyes there's always one free to do something silly: the Lisp Alien's eyes do the
// wave. Each shuts in turn, from one end to the other and back, and round again, faster and faster,
// until they've lost count and all fly open at once. (Its looks "wink1", "wink2"...: that eye shut.)

import { wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';

const ROUNDS = [150, 95, 60, 45];      // ms an eye stays shut, round by round

export default {
  label: 'Eye wave',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    const looks = designOf(me).body.variants, winks = Object.keys(looks).filter(k => k.startsWith('wink'));
    // From left to right as they're drawn: the lower row and the upper one mixed.
    const eyes = designOf(me).body.eyes.at, order = winks.map((name, k) => [name, eyes[k][0]]).sort((a, b) => a[1] - b[1]).map(([name]) => name);
    try {
      for (const [k, ms] of ROUNDS.entries()) {
        for (const name of k % 2 ? [...order].reverse() : order) { p.variant = name; await wait(ms, g); }
        p.variant = null;
        await wait(ms, g);
      }
      p.eyes = 'closed';
      await wait(160, g);
      p.eyes = 'wide';
      pulse(me, 'stretch');
      const y = me.bbox ? me.bbox.t : me.y - 14 * me.s;
      for (const d of [-1, 1]) fx.star(me.x + (me.face * 3 + d * 5) * me.s, y + 3 * me.s, 420);
      await wait(520, g);
    } finally { p.variant = null; p.eyes = 'center'; }
    await wait(260, g);
  },
};
