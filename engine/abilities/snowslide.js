// A penguin and that much snow: down on its belly and off, farther than ever, with a bow wave of snow before it that gets bigger and bigger, until
// it is in the middle of it and only the feet stick out. They kick. They think about it. They kick again... and there it is, with a cap of
// snow and very pleased.

import { env, wait, animate, clamp, easeOut, hash, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { SNOW } from './snowball.js';
import { onHead, snowOn, snowUnder } from './insnow.js';
import { flop, spray } from './slide.js';
import { settleDown, shake, snowBurst } from './snowdive.js';

const FAR = 62, NEAR = 18;       // how far it goes, and the least that is worth it, its pixels
const SPEED = 66;                // at the start, its pixels per second
const BEAK = 8;                  // how far before its middle its beak is, on its belly
const IN = 13;                   // so far it goes on into its own wave
const HEAP = { w: 27, h: 9 };    // the wave when it is in it
const CARRIES = 26;              // units of snow in it at most: the rest flies to the sides

// A mound of snow with its lowest row at (0, -1), round at the top.
function moundPx(w, h) {
  const px = [], half = w / 2;
  for (let c = -Math.floor(half); c < Math.ceil(half); c++) {
    const out = (c + 0.5) / half, top = Math.max(1, Math.round(h * (1 - out * out) ** 0.7));
    for (let r = 0; r < top; r++) px.push([c, -1 - r, SNOW[r === 0 ? 3 : r === top - 1 ? 0 : out > 0.55 ? 2 : hash(c, r, 7) < 0.6 ? 0 : 1]]);
  }
  return px;
}

export default {
  label: 'Snow slide',
  snowSize: 'big',
  wide: FAR + IN + HEAP.w / 2,
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g), face = me.face || 1, room = d => snow.room(d, (FAR + IN) * s, HEAP.w / 2 + 2);
    const dir = snow && [face, -face].find(d => room(d) >= (NEAR + IN) * s);
    if (!dir) return false;
    const far = room(dir) - IN * s, over = Math.min(4, snow.above(me.x + dir * BEAK * s) / s);
    // The wave: `at` of its pixels before its middle, and its feet, up out of the back of it.
    const wave = { kind: 'bowwave', owner: me, at: BEAK + 3, w: 0, h: 0, drawFront(now) {
      if (wave.w >= 3) blit(moundPx(Math.round(wave.w), wave.h), me.x + dir * wave.at * s, me.y, s, now, null);
    } };
    const feet = { kind: 'feet', owner: me, out: 0, kick: 0, drawFront(now) {
      if (feet.out <= 0) return;
      const { ctx } = env, ink = [me.look.color('@f', 0, 0, now), me.look.color('@F', 0, 0, now)];
      for (const k of [0, 1]) {
        ctx.save();
        ctx.translate(me.x + dir * (wave.at - wave.w / 2 + 4.5 + 2.5 * k) * s, me.y - (3.5 + 2 * k) * s);
        ctx.rotate(dir * (0.75 + (k ? 1 : -1) * 0.42 * feet.kick));
        ctx.fillStyle = ink[k];
        // (a leg, and at its end the foot across it, toes up)
        const long = 6 * feet.out * s, x = dir > 0 ? -1 : 0;
        ctx.fillRect(x * long, -s / 2, long, 1.5 * s);
        ctx.fillRect(dir > 0 ? -long - s : long - s, -3 * s * feet.out, 2 * s, 4 * s * feet.out);
        ctx.restore();
      }
    } };
    const kicks = (ms, every) => animate(ms, g, t => { feet.kick = Math.sin(clockNow() / every) * Math.min(1, 6 * (1 - t)); });
    let units = 0, gone = 0, on = null;
    // It moves on so far, and what lies there comes along.
    const goes = way => {
      snow.foot.by(dir * way);
      if (way > gone) units += snow.dig(from().x + dir * gone, from().x + dir * way, { to: 1.2 });
      gone = Math.max(gone, way);
    };
    const from = snow.at(me.x + dir * BEAK * s);
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(260, g);
      p.eyes = 'center';
      await flop(g, dir);
      props.add(wave);
      let next = 0;
      const ms = clamp(2 * far / (SPEED * s), 0.7, 2.1) * 1000;
      await animate(ms, g, t => {
        const way = far * easeOut(t), big = Math.min(1, way / (45 * s));
        goes(way);
        Object.assign(wave, { w: 4 + 13 * big, h: 2 + over + 4 * big, at: BEAK + 1 + 4 * big });
        if (t * ms < next) return;
        next += 70;
        spray(me, dir, 1 - 0.7 * t);
        const { x } = me, spills = Math.max(0, units - CARRIES);
        units -= spills;
        snow.fling(spills, x + dir * (BEAK + 4) * s, { dir, far: [3, 11], high: [4, 9], n: 2, y: me.y - wave.h * s });
      });
      // It goes on, the wave doesn't.
      const { w, h, at } = wave;
      await animate(420, g, t => {
        const k = easeOut(t);
        goes(far + IN * s * k);
        Object.assign(wave, { w: lerp(w, HEAP.w, k), h: lerp(h, Math.max(h, HEAP.h), k), at: lerp(at, 1, k) });
      });
      snowBurst(me.x, me.y - 6 * s, s, 12, 0.8);
      props.add(feet);
      await animate(160, g, t => { feet.out = t; });
      await wait(320, g);
      await kicks(850, 42);
      await wait(420, g);
      await kicks(560, 26);
      // Poff!
      const { x } = me, cap = Math.min(5, units), heap = HEAP.w / 2 * s;
      snowBurst(x, me.y - 6 * s, s, 22, 1.1);
      snow.strew((units - cap) * 0.7, x - heap, x + heap);
      snow.fling((units - cap) * 0.3, x, { n: 12, far: [6, 18], high: [6, 14], y: me.y - 4 * s });
      units = cap;
      props.delete(feet);
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side', eyes: 'wide' });
      setShape(me, 'normal', 'front');
      on = snowOn(me, () => [onHead(me, 9, 3)]);
      const { h: high } = wave;
      await animate(420, g, t => { me.jump = 4 * 5 * s * t * (1 - t); Object.assign(wave, { h: high * (1 - t), w: HEAP.w + 4 * t }); });
      me.jump = 0;
      props.delete(wave);
      p.eyes = 'closed';
      await animate(700, g, t => { p.armL = p.armR = 0.7 + 0.5 * Math.sin(t * 4 * Math.PI * 2); });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      props.delete(on); on = null;
      snow.fling(units, me.x, { y: (me.bbox?.t ?? me.y - 14 * s), n: 9, far: [5, 12], high: [1, 5] });
      await shake(g, 420);
    } finally {
      for (const o of [wave, feet, on]) if (o) props.delete(o);
      settleDown(me);
      Object.assign(p, { variant: null, armL: 'side', armR: 'side', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
