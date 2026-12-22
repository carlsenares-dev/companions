// Jingling along, as one of Santa's elves does: side-on on quick little steps (the bobbing walk of
// patter.js), and now and then the little gold bell on the tip of its hat jingles, a note floating up
// off it. jingle() is for its other moves too (a pogo bounce, a heel click, a present sent off), and
// bellOf() is where its bell is ("bell": [col, row] in its design's body and side view). Carrying
// something (me.carry), it walks with its arms held out in front.

import { clockNow } from '../clock.js';
import { tick, rand, pick } from '../core.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { bodyPoint } from './snooze.js';

export const GOLD = ['#FFE27A', '#FFD23F', '#C9921A'];

// Where its bell is on screen, front or side-on (turned with it); over its head without one, or
// when another hat is on instead of its own.
export function bellOf(me) {
  const body = me.design.body, at = Object.hasOwn(body, 'bell') && (me.view === 'side' && body.side ? body.side.bell : body.bell);
  if (!at || (me.outfit.head && me.outfit.head !== 'none')) return { x: me.x, y: me.bbox ? me.bbox.t : me.y - 20 * me.s };
  return bodyPoint(me, at);
}

// A jingle: a little gold note (or n of them) floating up off its bell, and a glint.
export function jingle(me, n = 1) {
  const q = bellOf(me), s = me.s, k = Math.max(1, Math.round(s * 0.55));
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, GOLD[i % 2]]), x: q.x + rand(-1, 1) * s, y: q.y - 3 * s,
      vx: rand(-4, 4) * s, vy: -rand(5, 8) * s, life: 800, scale: k });
  }
  fx.emit({ kind: 'square', x: q.x, y: q.y, life: 240, size: 0.7, color: '#FFFFFF', fade: 0.9 });
}

export default {
  label: 'Jingles along',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();      // already there
    let done = false, next = clockNow() + rand(150, 400);
    const walk = bobWalk(ledge, toX, g, opts, 0.7).finally(() => { done = true; });
    walk.catch(() => {});
    while (!done) {
      await tick(g);
      if (me.carry) me.pose.armR = 'forward';                 // (something in its arms: presents for Santa, helpsanta.js)
      if (!done && clockNow() > next) { next = clockNow() + rand(550, 950); jingle(me); }
    }
    return walk;
  },
};
