// Napping tucked up in its shell (snailshell.js), with a tiny sign hung on its door: a little wooden
// board with a "Z" on it, swaying a little on its string. Waking, the sign pops off in a puff, its
// eye stalks peek out first, it blinks and slides out.

import { clockNow } from '../clock.js';
import { chance } from '../core.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { tuckIn, comeOut } from './snailshell.js';

// The sign, hung from its top middle (0, 0): a string to a nail, the board and its "Z".
const SIGN = sprite([
  '...n...',
  '..n.n..',
  '.n...n.',
  'wwwwwww',
  'wWzzzWw',
  'wWWzWWw',
  'wWzzzWw',
  'wwwwwww',
].join('\n'), { n: '#8A6A4A', w: '#9A6B3E', W: '#D9A868', z: '#4A3426' }, -3, 0);
const DOOR = [10, 8];                // where the sign hangs: over the opening of its shell (its "shell" look)

const signs = new WeakMap();

// The sign, hung on its door, swaying a little.
function signProp(me) {
  const t0 = clockNow();
  const o = { kind: 'sign', redraw: 'calm', owner: me, drawFront(now) {
    const q = cellPoint(me, DOOR), s = me.s, sway = Math.round(Math.sin((now - t0) / 700) * 0.6);
    blit(SIGN, q.x + sway * s - s / 2, q.y - 3 * s, s, now, null);
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Naps in its shell',
  sleep: {
    zeds: me => { const q = cellPoint(me, [6, 3]); return { x: q.x, y: q.y - 2 * me.s }; },
    async fallAsleep(g) {
      const me = g.me;
      me.pose.sit = false;
      await tuckIn(g, chance(0.5) ? 1 : -1);
      me.pose.eyes = 'closed';
      signs.set(me, signProp(me));
      fx.puff(cellPoint(me, DOOR).x, cellPoint(me, DOOR).y, me.s);
    },
    async wakeUp(g) {
      const me = g.me, sign = signs.get(me);
      signs.delete(me);
      if (sign) {
        const q = cellPoint(me, DOOR);
        props.delete(sign);
        fx.puff(q.x, q.y + me.s, me.s);
      }
      await comeOut(g, { peek: 900 });
    },
  },
};
