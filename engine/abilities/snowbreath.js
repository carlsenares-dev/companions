// The baby dragon makes a snowball, a nudge at a time, beside its feet. It is so proud of it that it has to have a closer look... and there it
// goes, melted by its breath. Another one, then! That one it only breathes on because it can't believe it. Never a ball in the air for this one.

import { wait, animate, chance, lerp, rand } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { SNOW, bigSnowball } from './snowball.js';
import { pinned, snowUnder } from './insnow.js';
import { noseOf, smokeRing } from './smokering.js';
import { isHot, steam, thaws } from './snowmelt.js';

const BESIDE = 11;               // how far from its middle the ball is, its pixels
const SIZES = [1.4, 2.4, 3.5];   // how big it gets with each nudge
const WATER = ['#BFE6FA', '#E3F5FF'];

// What is left of a ball: a little puddle, `w` pixels wide.
function puddleProp(me, at) {
  const k = { kind: 'puddle', owner: me, w: 0, alpha: 1, draw(now) {
    const w = Math.round(k.w), px = [];
    for (let c = 0; c < w; c++) px.push([c - (w >> 1), -1, c > w * 0.2 && c < w * 0.6 ? WATER[1] : WATER[0]]);
    blit(px, k.x, k.y, me.s, now, null);
  } };
  props.add(k);
  return pinned(k, at);
}

export default {
  label: 'Warms snowball',
  snowSize: 'small',
  always: isHot,                  // (its icy outfit's breath melts none: that one throws a ball up like others)
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = isHot(me) && snowUnder(g), face = me.face || 1;
    const side = snow && [face, -face].find(d => snow.room(d, 6 * s) >= 6 * s);
    if (!side) return false;
    const at = snow.at(me.x + side * BESIDE * s), melting = thaws(g, snow, 4000);
    melting.catch(() => {});
    let ball = null, puddle = null, ring = null;
    try {
      for (const first of [true, false]) {
        // A little snow to a heap, a nudge at a time, till it's a ball.
        setShape(me, 'normal', 'front');
        p.eyes = side > 0 ? 'right' : 'left';
        ball = pinned(bigSnowball(me, { r: 0 }), at);
        for (const r of SIZES) {
          const { x } = at(), was = ball.r;
          snow.dig(x - 3 * s, x + 3 * s, { to: 1.2, most: 0.8 });
          await animate(first ? 240 : 170, g, t => { me.rot = side * 0.12 * Math.sin(Math.PI * t); if (t > 0.4) ball.r = lerp(was, r, (t - 0.4) / 0.6); });
          for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: me.y - 2 * s, vx: rand(-6, 6) * s, vy: -rand(4, 9) * s, g: 50 * s, life: 340, size: rand(0.4, 0.7), color: SNOW[1], fade: 1 });
        }
        me.rot = 0;
        if (puddle) { props.delete(puddle); puddle = null; }
        // Look at that!
        p.eyes = 'center';
        p.variant = 'awe';
        if (first) for (let k = 0; k < 2; k++) await animate(200, g, t => { me.jump = 2 * s * Math.sin(Math.PI * t); });
        else await wait(300, g);
        me.jump = 0;
        p.variant = null;
        // Closer...
        setShape(me, 'side', 'side', side);
        await wait(300, g);
        await animate(220, g, t => { me.rot = side * 0.16 * t; });
        puddle = puddleProp(me, at);
        let next = 0;
        await animate(first ? 900 : 700, g, t => {
          ball.r = SIZES.at(-1) * (1 - t);
          puddle.w = 8 * t;
          if (t * 900 < next) return;
          next += 90;
          const nose = noseOf(me), { x, y } = at();
          fx.emit({ kind: 'square', x: nose.x + side * s, y: nose.y + s, vx: side * rand(4, 8) * s, vy: rand(4, 9) * s, life: 320, size: rand(0.5, 0.8), color: '#F4F1EE', shrink: true, fade: 0.7 });
          steam(me, x + rand(-3, 3) * s, y - 2 * ball.r * s, 1);
        });
        props.delete(ball); ball = null;
        p.eyes = 'wide';
        await wait(first ? 500 : 350, g);
        me.rot = 0;
        p.eyes = 'center';
      }
      // It looks at you. It didn't do anything.
      setShape(me, 'normal', 'front');
      await wait(650, g);
      const nose = noseOf(me);
      ring = smokeRing(me, nose.x, nose.y, { rise: 10, ms: 900 });
      p.eyes = chance(0.5) ? 'left' : 'right';
      await animate(900, g, t => { puddle.w = 8 * (1 - t); });
    } finally {
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
      if (ball) props.delete(ball);
      if (puddle) props.delete(puddle);
      if (ring) props.delete(ring);
    }
  },
};
