// Going along square by square (Ninety, the snake): it lets itself down onto the ground and is a line, goes there, and
// piles itself up again. A little way it goes as it stands, a square at a time.

import { wait } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { CELL, asLine, headOver, into, outOf } from './snakeline.js';

const SHORT = 17;                // a way shorter than that it goes as it stands (its pixels)
const MS = 170;                  // a square

export default {
  label: 'Goes square by square',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose, s = me.s, geo = ledge.geom();
    if (!geo) return false;
    const dx = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - dx), ms = MS / ((me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1));
    if (!dir) return true;
    setShape(me, 'normal', 'front');
    snapShape(me);
    let last = { x: geo.x1, y: geo.y };
    const from = x => () => { const q = ledge.geom(); if (q) last = { x: q.x1, y: q.y }; return { x: last.x + x, y: last.y }; };
    if (Math.abs(goal - dx) < SHORT * s) {
      const n = Math.max(1, Math.round(Math.abs(goal - dx) / (CELL * s)));
      p.eyes = dir > 0 ? 'right' : 'left';
      try {
        for (let k = 1; k <= n; k++) {
          await wait(ms, g);
          if (!ledge.geom()) return false;
          ({ x: me.x, y: me.y } = from(dx + ((goal - dx) * k) / n)());
        }
      } finally { p.eyes = 'center'; }
      return true;
    }
    const here = from(dx), there = from(goal), line = asLine(me, here);
    let ok = false;
    try {
      const out = outOf(me, here, dir);
      line.end = headOver(dir);
      await line.go(g, [...out, ...into(out.at(-1), there, dir, s)], ms, () => { if (!ledge.geom()) throw GONE; });
      ok = true;
    } catch (e) { if (e !== GONE) throw e; } finally { line.done(ok && dir); p.eyes = 'center'; }
    if (!ok) return false;
    ({ x: me.x, y: me.y } = there());
    return true;
  },
};
const GONE = new Error('the surface is gone');
