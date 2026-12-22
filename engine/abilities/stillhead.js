// The still head, every hen's trick: her head stays exactly where it is, and her feet too, while all
// the rest of her sways back and forth and dips and rises underneath it, round and round, quicker and
// quicker, to a little tune. Then she's done, and rather pleased with herself.
//
// Her design draws her head at different places over her body as looks of her side view, named
// "still" and how far it is ahead of and above its usual place ("stillm21": two behind, one up);
// here her body moves the other way, so on the screen it's the body that goes and the head that stays.

import { wait, rand, chance } from '../core.js';
import { pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { ownLook, plainLook } from './ownlook.js';
import { turnTo } from './jump.js';

// Round once: where her head is over her body (ahead, above), so the body swings back, down and up in front.
const ROUND = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-1, 0]];
const TUNE = ['#F2B441', '#E5383B', '#3F6B5F'];

function note(me, k) {
  const s = me.s;
  fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, TUNE[k % 3]]), x: me.x - me.face * rand(6, 10) * s, y: me.y - rand(12, 15) * s,
    vx: -me.face * rand(1, 4) * s, vy: -7 * s, life: 1100, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
}

export default {
  label: 'Holds her head perfectly still',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1, x0 = me.x;
    turnTo(me, face);
    await wait(350, g);
    me.moving = true;
    try {
      let k = 0;
      for (const [rounds, ms, back] of [[1, 125, false], [1, 105, true], [3, 70, false]]) {
        for (let n = 0; n < rounds; n++) {
          for (const i of ROUND.keys()) {
            const [ahead, above] = ROUND[back ? (ROUND.length - i) % ROUND.length : i];
            if (ahead || above) ownLook(me, `still${ahead}${above}`.replace('-', 'm'), { view: 'side', face, leg: me.shapes.side.leg - above });
            else plainLook(me, face);
            me.x = x0 - face * ahead * s;
            if (i % 5 === 0) note(me, k++);
            await wait(ms, g);
          }
        }
      }
    } finally {
      me.moving = false;
      me.x = x0;
      plainLook(me, face);
    }
    await wait(250, g);
    plainLook(me);
    p.eyes = 'closed';
    pulse(me, 'stretch');
    fx.star(me.x + 6 * s, me.y - 18 * s, 450);
    await wait(600, g);
    p.eyes = 'center';
  },
};
