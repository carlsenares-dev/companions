// A lump of coal for the naughty: he wags a finger ("Naughty!"), digs a lump of coal out of his
// pocket and lobs it at the pest: thunk, a puff of soot, and it's down; the lump lies there a
// moment. In a duel it bonks the other from afar.
//
// tossCoal() is for his list too: a lump for anyone naughty on screen (nicelist.js).

import { wait, clamp, rand, pick } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { arc } from './pebble.js';
import { EMPTY } from './weapons.js';

// A lump of coal, its middle at (0, 0): black with a dull glint.
const LUMP = [[-1, -1, '#3A3536'], [0, -1, '#5A5455'], [-2, 0, '#1E1A1C'], [-1, 0, '#2A2526'], [0, 0, '#3A3536'], [1, 0, '#2A2526'], [-1, 1, '#141113'], [0, 1, '#1E1A1C'], [1, 1, '#141113']];
const SOOT = ['#2A2526', '#3A3536', '#5A5455', '#7A7475'];

// A lump of coal as a prop in front of everyone: held (a function giving where) or at x, y.
function lumpProp(owner, { held = null, x = owner.x, y = owner.y } = {}) {
  const c = { kind: 'coal', owner, held, x, y, alpha: 1 };
  c.drawFront = now => { const q = c.held ? c.held() : c, s = owner.s; blit(LUMP, q.x - s / 2, q.y - s / 2, s, now, null); };
  props.add(c);
  return c;
}

// A puff of soot where it lands.
export function soot(x, y, s, n = 12) {
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y - rand(0, 2) * s, vx: rand(-10, 10) * s, vy: -rand(4, 12) * s, g: 12 * s,
      life: rand(450, 750), size: rand(0.5, 1), color: pick(SOOT), shrink: true, fade: 0.9 });
  }
}

// A lump of coal out of his pocket and lobbed from his hand on `arm` ('L' or 'R') onto `at` (a
// point): thunk, soot, and the lump lies there a moment (unless it bounced off someone: lie false).
// Resolves when it lands.
export async function tossCoal(g, at, { arm = 'R', height = null, lie = true } = {}) {
  const me = g.me, p = me.pose, s = me.s, key = 'arm' + arm, keep = p.grip;
  p.grip = EMPTY;                                          // (whatever he carries, put away)
  const lump = lumpProp(me, { held: () => handPoint(me, arm) });
  try {
    p[key] = 'up';
    await wait(240, g);
    p[key] = 'hold';
    const from = handPoint(me, arm), far = Math.abs(at.x - from.x) / s;
    await arc(g, lump, from, at, clamp(far * 15, 320, 900), height ?? clamp(far * 0.3, 5, 26));
    soot(lump.x, lump.y, s);
    if (lie) fx.emit({ kind: 'sprite', art: LUMP, x: at.x - s / 2, y: at.y - s / 2, life: 2400, scale: s, fade: 1 });   // it lies there a moment
  } finally {
    props.delete(lump);
    p[key] = 'side';
    p.grip = keep;
  }
}

export default {
  label: 'A lump of coal',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      // He wags a finger at it: naughty! (In a duel there's no time for that.)
      const word = say(g, 'Naughty!', 900).catch(() => {});
      if (!mite.foe) {
        for (let k = 0; k < 3; k++) { p[key] = 'up'; await wait(130, g); p[key] = 'reach'; await wait(130, g); }
        await word;
      }
      // Into his pocket for a lump of coal, and it's lobbed onto the pest.
      p[key] = 'down';
      await wait(220, g);
      const aim = { x: mite.x, y: mite.y - 2 * s };
      await tossCoal(g, aim, { arm, lie: !mite.foe });
      mite.hit = 1;
      killMite(mite);
      await wait(250, g);
    } finally {
      Object.assign(p, { [key]: 'side', eyes: 'center' });
    }
  },
};
