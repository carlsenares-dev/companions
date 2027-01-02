// Its hands are its mouth (Ticki). It looks down at them, takes hold of them and tries a few faces: a quarter past nine
// is quite straight. Twenty past eight, oh dear, how sad. Ten past ten: a smile, the way clocks smile in every shop
// window. It keeps that up as long as it can. The hands tremble, and boing, it's as late as it was. At ten past ten
// itself there's nothing to do but beam.

import { wait, animate, clockNow, easeInOut, rand, may, lerp } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import * as fx from '../particles.js';
import { MINUTE, dial, awayFrom, shownTime, setHands, turnHands, realTime, timeNow } from './clockhands.js';

const NEAR = 5 * MINUTE;                               // so close to ten past ten it smiles by itself
const FACES = [[9, 15, 420, 620], [8, 20, 520, 950]];       // hour, minute, ms to get there, ms it stays

function glitter(me, n) {
  const at = pointOf(me, [6, 9]), s = me.s;
  for (let i = 0; i < n; i++) fx.star(at.x + rand(-6, 6) * s, at.y + rand(-8, 3) * s, rand(350, 700));
}

// Its hands make a sad face and a smile, then turn back to the time.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  try {
    p.eyes = 'down';
    const now = shownTime(me), back = dial(me, 8, 20, -1), forward = dial(me, 8, 20);
    await turnHands(g, now - back < forward - now ? back : forward, 2200, easeInOut);
    p.eyes = 'up';
    await wait(1700, g);
    await turnHands(g, dial(me, 10, 10), 2100, easeInOut);
    p.eyes = 'center';
    await wait(3000, g);
    p.eyes = 'down';
    const from = shownTime(me), half = 720 * MINUTE, turns = Math.round((from - timeNow(me)) / half) * half;
    await animate(2300, g, t => { setHands(me, lerp(from, timeNow(me) + turns, easeInOut(t))); });
  } finally {
    realTime(me);
    p.eyes = eyes;
  }
}

export default {
  label: 'Makes faces',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    try {
      if (awayFrom(me, 10, 10) < NEAR) {
        p.eyes = 'down';
        await wait(500, g);
        p.eyes = 'wide';
        glitter(me, 3);
        await wait(450, g);
        p.eyes = 'closed';
        p.armL = p.armR = 'up';
        await happyHop(g, 2);
        glitter(me, 4);
        await wait(900, g);
        p.armL = p.armR = 'side'; p.eyes = 'center';
        await wait(700, g);
        return;
      }
      p.eyes = 'down';
      await wait(650, g);
      p.armL = p.armR = 'hold';
      for (const [hour, minute, ms, rest] of FACES) {
        p.eyes = 'down';
        await turnHands(g, dial(me, hour, minute, hour === 8 ? -1 : 1), ms, easeInOut);
        p.eyes = hour === 8 ? 'up' : 'center';
        await wait(rest, g);
      }
      p.eyes = 'down';
      await turnHands(g, dial(me, 10, 10), 750, easeInOut);
      p.eyes = 'center';
      pulse(me, 'stretch');
      glitter(me, 3);
      await wait(900, g);
      // It holds them there.
      const ten = shownTime(me);
      p.eyes = 'wide';
      await animate(850, g, t => { setHands(me, ten - 9 * MINUTE * t + 5 * MINUTE * t * Math.sin(clockNow() / 21)); me.bob = t > 0.4 && Math.floor(clockNow() / 40) % 2 ? Math.max(1, Math.round(s * 0.3)) : 0; });
      me.bob = 0;
      // Boing. A little past it, and back, and there.
      p.armL = p.armR = 'up';
      pulse(me, 'squash');
      const at = pointOf(me, [6, 9]);
      for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x: at.x, y: at.y, vx: rand(-13, 13) * s, vy: rand(-13, 5) * s, life: 300, size: 0.7, color: i % 2 ? '#FFFFFF' : '#FFC93C', shrink: true });
      const from = shownTime(me), now = timeNow(me), turns = Math.round((from - now) / (12 * 60 * MINUTE)) * 12 * 60 * MINUTE;       // (the same hour on the dial, not many turns off)
      await animate(900, g, t => { const k = Math.exp(-5.5 * t) * Math.cos(t * 17); setHands(me, timeNow(me) + turns + (from - now - turns) * k); });
      realTime(me);
      p.armL = p.armR = 'side';
      await wait(450, g);
      p.eyes = 'down';
      await wait(500, g);
      p.eyes = 'center';
      await wait(400, g);
    } finally {
      realTime(me);
      me.bob = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
