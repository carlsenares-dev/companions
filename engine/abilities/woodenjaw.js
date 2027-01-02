// The lever on his back (a rigid tail in profile) lifts as the toothed block drops down his coat.
import { wait, animate, easeInOut, lerp } from '../core.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';

const OPEN = [
  null,
  ['KWWF', 'KKK.', 'WWF.', 'BBB.'],
  ['KWWF', 'KKK.', 'KKK.', 'WWF.', 'BBB.'],
  ['KWWF', 'KKK.', 'KKK.', 'KRK.', 'WWF.', 'BBB.'],
];

export function jaw(me, amount, { paint = false } = {}) {
  const rows = OPEN[Math.round(amount * 3)];
  const patch = rows ? { col: 6, row: 10, rows } : null;
  if (patch && paint) {
    const body = (me.look.design || me.design).body;
    const art = body.side.art;
    const from = (row, cols) => cols.map(col => inkAt(body, 'side', col, row));
    patch.rows = [...rows];
    patch.rows[0] = art[10].slice(6, 10);
    patch.rows[rows.length - 2] = art[10].slice(7, 10) + '.';
    patch.rows[rows.length - 1] = art[11].slice(6, 9) + '.';
    patch.inks = rows.map((_, i) => i === rows.length - 2 ? from(10, [7, 8, 9]) :
      i === rows.length - 1 ? from(11, [6, 7, 8]) : []);
  }
  me.pose.patch = patch;
  me.pose.tail = 1.32 * amount;
}

const SHELL = ['#9D502D', '#D78743', '#FFCE74'];
const NUT = sprite('.bb.\nbcba\nbbba\n.aa.', { a: SHELL[0], b: SHELL[1], c: SHELL[2] }, -2, -2);
const MEAT = sprite('a.a\nbab\n.b.', { a: '#FFDC80', b: '#E39A39' }, -1, -1);

// Drawn relative to his boots, also while the window moves. A cracked nut has only the kernel left.
export function walnut(me) {
  const o = { kind: 'walnut', owner: me, x: -1, y: -2, cracked: false };
  o.drawFront = now => blit(o.cracked ? MEAT : NUT, me.x + me.face * o.x * me.s, me.y + o.y * me.s, me.s, now);
  props.add(o);
  return o;
}

// Scoop it up in one hand, toss it and catch it between his teeth. A short throw in a duel.
export async function load(g, nut, quick = false) {
  const me = g.me, p = me.pose;
  p.eyes = 'down';
  await animate(quick ? 220 : 560, g, t => {
    const a = easeInOut(t) * 1.6;
    p.armR = a;
    nut.x = -1 + 4 * Math.sin(a); nut.y = -6 + 4 * Math.cos(a);
  });
  p.eyes = 'up';
  await animate(quick ? 340 : 840, g, t => {
    nut.x = 3 + t + 4 * Math.sin(Math.PI * t);
    nut.y = -6.15 - 9 * 4 * t * (1 - t);
    p.armR = 1.6 * (1 - t);
    jaw(me, easeInOut(Math.min(1, t * 1.6)));
    if (t > 0.6) p.eyes = 'center';
  });
  p.armR = 'side';
  await wait(quick ? 100 : 480, g);
  await animate(quick ? 70 : 110, g, t => { jaw(me, 1 - t * t); nut.y = lerp(-6, -8, t * t); });
  nut.cracked = true;
  p.eyes = 'closed';
  fx.burst(me.x + me.face * 4 * me.s, me.y - 8 * me.s, me.s, SHELL, 11, 12, 32, 490);
}
