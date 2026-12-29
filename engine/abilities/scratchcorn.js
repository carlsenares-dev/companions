// Scratching for corn: she scratches up the ground with one foot and the other, dirt flying behind
// her, has a look, and there's a golden kernel of corn. She pecks at it, once, twice... it
// starts to rattle, and pop! it's popcorn, up over her head it goes, and she catches it in her beak.

import { wait, animate, lerp, rand, pick, chance } from '../core.js';
import { pulse, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { featherPuff } from './henflap.js';

const DIRT = ['#A87B4F', '#8A6240', '#C49A6C'];
const PECK = 5;                 // how far ahead of her middle her beak meets the ground, her pixels
const KERNEL = sprite(['.YY.', 'YHYo', 'YYYo', '.WW.'].join('\n'), { Y: '#FFC93C', H: '#FFF0A8', o: '#E59A1B', W: '#FFF3CF' }, -2, -4);
const HOT = sprite(['.OO.', 'OHOr', 'OOOr', '.WW.'].join('\n'), { O: '#FF9A2E', H: '#FFE08A', r: '#E0601B', W: '#FFE3B0' }, -2, -4);
const POPPED = sprite(['.WW.WW.', 'WWWWWCW', 'WCWWWWW', '.WWYWWC', 'WWWWYWW', 'WCWW.W.'].join('\n'), { W: '#FFFDF4', C: '#EBDDB8', Y: '#FFC93C' }, -3, -6);

// A few quick pecks at the ground: her head goes down and comes up again; tap(k) as her beak hits it.
export async function peck(g, times, tap = () => {}, ms = 200) {
  const p = g.me.pose;
  for (let k = 0; k < times; k++) {
    await animate(ms * 0.45, g, t => { p.nod = t * t; });
    tap(k);
    await animate(ms * 0.55, g, t => { p.nod = 1 - t; });
  }
  p.nod = 0;
}

// One foot scratching back, dirt flying up behind her.
async function scratch(g, dir, foot) {
  const me = g.me, p = me.pose, s = me.s;
  p.legs = 'walk';
  await animate(110, g, t => { p.stride = foot * lerp(0, -Math.PI / 2, t); });
  for (let i = 0; i < 6; i++) {
    fx.emit({ kind: 'square', x: me.x - dir * rand(0, 3) * s, y: me.y - s, vx: -dir * rand(12, 30) * s, vy: -rand(8, 22) * s, g: 80 * s,
      life: rand(320, 520), size: rand(0.45, 0.8), color: pick(DIRT), fade: 1 });
  }
  await animate(130, g, t => { p.stride = foot * lerp(-Math.PI / 2, Math.PI / 2, t); });
  await animate(70, g, t => { p.stride = foot * lerp(Math.PI / 2, 0, t); });
  p.legs = 'stand';
}

export default {
  label: 'Finds popcorn',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    const room = d => (d > 0 ? q.x2 - me.x : me.x - q.x1) > 9 * s, face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    const dir = room(face) ? face : -face;
    turnTo(me, dir);
    await wait(300, g);
    const corn = { kind: 'corn', owner: me, ledge: base, dx: me.x + dir * PECK * s - q.x1, x: 0, y: 0, art: KERNEL, up: 0, shake: 0, shown: false };
    corn.draw = now => { if (corn.shown) blit(corn.art, Math.round(corn.x + (corn.shake ? (Math.floor(now / 40) % 2 ? 1 : -1) * corn.shake * s : 0)), corn.y - corn.up * s, s, now, null); };
    try {
      // Scratch, scratch, and a look.
      for (let n = 0; n < 2; n++) {
        await scratch(g, dir, 1);
        await scratch(g, dir, -1);
        if (n) { corn.shown = true; props.add(corn); fx.star(me.x + dir * PECK * s, me.y - 5 * s, 500); }
        await animate(200, g, t => { p.nod = 0.45 * t; });
        await wait(320, g);
        await animate(140, g, t => { p.nod = 0.45 * (1 - t); });
      }
      // Peck... peck, and the kernel gets hot and rattles.
      await peck(g, 3, () => fx.burst(me.x + dir * PECK * s, me.y - 2 * s, s, ['#FFC93C', '#FFF0A8'], 4, 8, 30, 260), 230);
      corn.shake = 0.5;
      await wait(260, g);
      corn.art = HOT;
      p.eyes = 'wide';
      await animate(420, g, t => { corn.shake = 0.5 + t; corn.up = t * 1.5 * Math.abs(Math.sin(t * 25)); });
      // Pop!
      const from = { x: corn.x, y: corn.y - 2 * s };
      Object.assign(corn, { ledge: null, draw: null, art: POPPED, shake: 0 });
      corn.drawFront = now => blit(corn.art, Math.round(corn.x), corn.y, s, now, null);
      corn.x = from.x; corn.y = from.y;
      fx.burst(from.x, from.y, s, ['#FFFFFF', '#FFF3CF', '#FFC93C'], 12, 16, 20, 380);
      turnTo(me, 0);
      p.eyes = 'up';
      featherPuff(me, 2);
      let open = false;
      await animate(950, g, t => {
        const mouth = pointOf(me, [6, 5]);
        corn.x = lerp(from.x, mouth.x, t);
        corn.y = lerp(from.y, mouth.y + 3 * s, t) - 4 * 16 * s * t * (1 - t);
        me.jump = t < 0.3 ? 3 * s * Math.sin(Math.PI * t / 0.3) : 0;
        if (!open && t > 0.6) { open = true; p.variant = 'bawk'; }
      });
      // Caught, and eaten.
      props.delete(corn);
      p.variant = null;
      p.eyes = 'closed';
      for (let k = 0; k < 3; k++) {
        pulse(me, 'squash');
        const m = pointOf(me, [6, 5]);
        fx.burst(m.x, m.y, s, ['#FFFDF4', '#EBDDB8', '#FFC93C'], 3, 7, 50, 320);
        await wait(230, g);
      }
      fx.heart(me.x, me.y - 16 * s, s);
      await wait(500, g);
    } finally {
      props.delete(corn);
      Object.assign(p, { nod: 0, legs: 'stand', stride: 0, variant: null, eyes: 'center' });
      me.jump = 0;
    }
  },
};
