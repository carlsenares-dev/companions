// A shield charge: it turns side-on, crouches behind its shield and stamps the ground, then
// charges, dust flying from its heels, and slams into the pest shield first with a clang. The pest
// goes flying, tumbling through the air, and is gone where it lands. It skids to a stop.
//
// For a companion that carries a shield in front of it when it's turned (Ares's side view, a
// hoplite's round shield): "front" in its side view says how far ahead of its middle the shield's
// face is (its pixels), 4 if it doesn't say.

import { wait, animate, lerp, clamp, easeOut, easeInOut, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { shove } from './weapons.js';

const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const CLANG = ['#FFFFFF', '#FFF1C1', '#FFD54A', '#F3C66B'];
const SPEED = 70;              // its pixels per second at full charge

// Thrown up and away off its surface, tumbling, and gone where it comes down.
async function flung(g, mite, dir) {
  const s = mite.s, x0 = mite.x, y0 = mite.y, far = 26 * s, high = 16 * s;
  mite.ledge = null;
  await animate(760, g, t => {
    mite.x = x0 + dir * far * easeOut(t);
    mite.y = y0 - high * 4 * t * (1 - t);
    mite.face = Math.floor(t * 14) % 2 ? 1 : -1;
    mite.hit = t < 0.25 ? 1 : 0;
  });
  killMite(mite);
}

export default {
  label: 'Shield charge',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const front = me.design.body.side?.front ?? 4;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    let flight = null;
    try {
      // Down behind the shield, leaning in, and a stamp or two.
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      await animate(200, g, t => { me.rot = dir * 0.1 * easeOut(t); });
      for (let k = 0; k < 2; k++) {
        await animate(150, g, t => { me.jump = 1.2 * s * Math.sin(Math.PI * t); });
        me.jump = 0;
        fx.burst(me.x - dir * 2 * s, me.y, s, DUST, 5, 5, 10, 300);
        await wait(110, g);
      }
      // The charge, faster and faster, its legs a blur, dust behind it.
      const to = mite.x - dir * (front + 1) * s, ms = clamp(Math.abs(to - me.x) / (SPEED * s), 0.18, 0.7) * 1000;
      const x0 = me.x;
      p.legs = 'walk'; p.stride = 0;
      await shove(g, to, ms, t => t * t, t => {
        p.stride = Math.abs(me.x - x0) / (1.4 * s);
        me.rot = dir * lerp(0.1, 0.16, t);
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x - dir * rand(3, 6) * s, y: me.y - rand(0, 1.5) * s, vx: -dir * rand(4, 10) * s, vy: -rand(2, 6) * s,
          life: rand(250, 420), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.8 });
      });
      // Clang: it stops dead, and the pest goes flying.
      p.legs = 'stand';
      const at = { x: me.x + dir * front * s, y: me.y - 5 * s };
      fx.burst(at.x, at.y, s, CLANG, 14, 13, 0, 340);
      fx.star(at.x, at.y - 3 * s, 420); fx.star(at.x + dir * 3 * s, at.y + 2 * s, 300);
      pulse(me, 'sideSquash');
      mite.hit = 1;
      flight = flung(g, mite, dir);
      flight.catch(() => {});                                  // (cut short, it stops with the rest)
      await animate(160, g, t => { me.rot = dir * lerp(0.16, -0.04, easeOut(t)); });
      // It skids to a stop, then stands tall.
      fx.burst(me.x, me.y, s, DUST, 7, 6, 10, 360);
      setShape(me, 'side', 'side', dir);
      await animate(260, g, t => { me.rot = dir * -0.04 * (1 - easeInOut(t)); });
      await flight; flight = null;
      await wait(150, g);
    } finally {
      Object.assign(p, { legs: 'stand', stride: 0 });
      me.rot = 0; me.jump = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
