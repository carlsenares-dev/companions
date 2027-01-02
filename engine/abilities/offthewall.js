// A pest! Up comes his wall, and he falls off it, right onto the pest. He says that this once it was on purpose.

import { wait, animate, clamp, lerp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { topOf } from '../pests.js';
import { baseOf } from '../travel.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { headroom } from './heavyblow.js';
import { placeOn } from './footing.js';
import { composed, wallRoom, wallProp, wallUp, cracked, shellBits, thud } from './humptyparts.js';

const NEAR = 19;                 // how close the pest comes before he lets himself fall (his pixels)

// From where he is to x() on screen in an arc `over` his pixels above the higher end, from height h0 to h1, turning `turns` times. It goes along with
// his place (home) when the window is moved.
async function falls(g, home, x, h0, h1, over, turns, ms) {
  const me = g.me, a = me.x - home().x, high = arcHeight(h0 - h1, over * me.s);
  me.rotAround = 'center';
  await animate(ms, g, t => { const q = home(); me.x = lerp(q.x + a, x(), t); me.y = q.y; me.jump = lerp(h0, h1, t) + 4 * high * t * (1 - t); me.rot = turns * 2 * Math.PI * t; });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: h1 });
}

export default {
  label: 'On purpose',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1, base = me.anchor && baseOf(me.anchor), home = placeOn(base, me.x, me.y), high = Math.min(10, wallRoom(me)), out = [];
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      await miteTo(g, mite, me.x + dir * NEAR * s, 420);
      const wall = wallProp(me, home, high || 1);
      out.push(wall);
      if (high) await wallUp(g, wall, high, duel ? 200 : 360);
      Object.assign(p, { armL: 'up', armR: 'up' });
      await animate(duel ? 90 : 300, g, t => { me.rot = -dir * 0.16 * Math.sin(Math.PI * t); });
      Object.assign(p, { sit: false, eyes: 'closed' });
      me.moving = true;
      const on = topOf(mite);
      await falls(g, home, () => (duel ? on.x : mite.x), me.jump, on.h, clamp((headroom(me) - Math.max(me.jump, on.h)) / s, 1, 6), dir, 400);
      // There.
      Object.assign(p, { armL: 'side', armR: 'side' });
      mite.hit = 1;
      fx.burst(me.x, me.y - on.h, s, ['#FFFFFF', '#E9E2D8'], 12, 12, 0, 340);
      shellBits(me, me.x, me.y - on.h - 4 * s, 6);
      p.patch = cracked(1);
      pulse(me, 'squash');
      await wait(130, g);
      mite.hit = 0;
      if (!duel) killMite(mite);
      p.eyes = 'wide';
      await falls(g, home, () => home().x, me.jump, 0, 7, -dir, 460);
      me.moving = false;
      thud(me, 6);
      await animate(260, g, t => { p.patch = cracked(1 - t); wall.up = 1 - t; });
      if (!duel) { Object.assign(p, { variant: 'proud', eyes: 'center' }); await wait(160, g); await say(g, 'On purpose.', 900); }
    } finally {
      for (const o of out) props.delete(o);
      me.moving = false;
      if (isCurrent(g)) composed(me); else { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); p.patch = null; }
    }
  },
};
