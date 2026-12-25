// Running as fast as he can, the Gingerbread Man's walk: side-on, leaning into it, his legs a blur
// and his arm pumping, bobbing up with every stride, with little puffs of dust kicked up behind him
// (its pace, "pace" in its moves, sets how fast). Now and then, on a long run on his own, he calls
// out "Run, run, as fast as you can!" as he goes (one somebody painted only runs).

import { clockNow } from '../clock.js';
import { tick, rand, chance, pick } from '../core.js';
import { speak } from '../speech.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { painted } from './anybody.js';

const LEAN = 0.13;                 // how far he leans into the run (radians)
const PUMP = 0.85;                 // how far his arm swings forward and back (radians)
const RISE = 0.9;                  // how high he bobs with every stride (his pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];
const CALL = 0.12;                 // how often a long run on his own comes with his call
const LONG = 70;                   // a long run, in his pixels

export default {
  label: 'Dashes along',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose, s = me.s;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();     // already there
    let done = false, bubble = null, closeAt = Infinity, dustAt = 0;
    const walk = bobWalk(ledge, toX, g, opts, RISE).finally(() => { done = true; });
    walk.catch(() => {});
    // His call, now and then: not in a duel or while playing with others.
    if (Math.abs(toX - me.x) > LONG * s && !g.duel && !g.together && !me.evil && !painted(me) && chance(CALL)) {
      speak(g, 'Run, run, as fast as you can!').then(b => { bubble = b; closeAt = clockNow() + 1800; }).catch(() => {});
    }
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        const now = clockNow();
        if (bubble && now > closeAt) { bubble.close().catch(() => {}); bubble = null; }
        if (p.legs !== 'walk') { me.rot = 0; continue; }       // (turning to go, or turning back)
        const stride = p.stride || 0;
        me.rotAround = 'feet'; me.rot = me.face * LEAN;
        p.armR = PUMP * Math.sin(stride);
        if (now > dustAt) {                                     // a puff of dust kicked up behind him
          dustAt = now + rand(120, 200);
          fx.emit({ kind: 'square', x: me.x - me.face * 4 * s, y: me.y - s / 2, vx: -me.face * rand(4, 10) * s, vy: -rand(2, 6) * s,
            life: rand(260, 380), size: rand(0.5, 0.8), color: pick(DUST), shrink: true, fade: 0.8 });
        }
      }
    } finally {
      me.rot = 0;
      if (typeof p.armR === 'number') p.armR = 'side';
      if (bubble) bubble.close().catch(() => {});
    }
    return walk;
  },
};
