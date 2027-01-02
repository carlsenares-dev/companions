// Oops (Medusa): a butterfly flutters by and lands on her snakes. They all look up at it, and so
// does she, and that's one look too many: it turns to stone and drops, clonk, at her side. "Oops!"
// She bends down and taps it, the stone cracks and flakes away, and off it flutters, none the
// worse; she waves it goodbye.

import { env, wait, animate, lerp, pick, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { say } from '../speech.js';
import { wave } from '../acts.js';
import { stoned, crumble } from './stone.js';
import { eyesOf } from './snakehair.js';

// The butterfly, wings open and folded up (a its wings, A their edges, k its body).
const OPEN = `
A.k.A
aAkAa
.a.a.
`;
const SHUT = `
.aka.
.AkA.
..k..
`;
export const WINGS = [{ a: '#7CC8FF', A: '#2E7FD6' }, { a: '#FFB347', A: '#D9661A' }, { a: '#FFA6D2', A: '#D6559A' }];
const art = (rows, colors, stone) => {
  const tags = { k: '#2A2230', ...colors };
  return sprite(rows, Object.fromEntries(Object.entries(tags).map(([k, c]) => [k, stone ? stoned(c) : c])), -2, -2);
};

// The butterfly as a prop, in front of everyone: flapping, or (as stone) still.
export function butterfly(me, colors) {
  const b = { kind: 'butterfly', owner: me, alpha: 1, x: 0, y: 0, stone: false, perched: false };
  const looks = { open: art(OPEN, colors, false), shut: art(SHUT, colors, false), stone: art(SHUT, colors, true) };
  b.drawFront = now => {
    const s = Math.max(1, Math.round(me.s * 0.8)), flap = b.perched ? Math.floor(now / 500) % 3 === 0 : Math.floor(now / 110) % 2 === 0;
    const px = b.stone ? looks.stone : flap ? looks.shut : looks.open, ctx = env.ctx;
    for (const [c, r, color] of px) { ctx.fillStyle = color; ctx.fillRect(Math.round(b.x + c * s), Math.round(b.y + r * s), s, s); }
  };
  props.add(b);
  return b;
}

export default {
  label: 'Stone butterfly',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, side = pick([-1, 1]);
    if (me.anchor?.rest === 'lean') return;                // (not while leaning on a wall)
    setShape(me, 'normal', 'front');
    let b = null;
    try {
      // It flutters in and lands on her snakes.
      b = butterfly(me, pick(WINGS));
      const top = () => ({ x: me.x + side * s, y: (me.bbox ? me.bbox.t : me.y - 16 * s) - 1 * s });
      const x0 = me.x + side * 40 * s, y0 = me.y - 25 * s;
      p.eyes = side > 0 ? 'right' : 'left';
      await animate(1800, g, t => {
        const q = top(), k = easeInOut(t);
        b.x = lerp(x0, q.x, k) + Math.sin(t * 9) * 3 * s * (1 - t);
        b.y = lerp(y0, q.y, k) + Math.sin(t * 13) * 2 * s * (1 - t);
        if (t > 0.6) p.eyes = 'up';
      });
      b.perched = true;
      // Everyone looks up at it: her snakes, and her.
      p.variant = 'curious';
      await wait(900, g);
      for (const e of eyesOf(me)) fx.burst(e.x, e.y, s, ['#FFFFFF', '#FFE14A'], 4, 4, 0, 240);
      await wait(200, g);
      // That's one look too many.
      b.stone = true;
      fx.burst(b.x, b.y, s, ['#B3ACA2', '#D2CCC2'], 6, 4, 0, 300);
      p.eyes = 'wide';
      await wait(500, g);
      const fx0 = b.x, fy0 = b.y, land = { x: me.x + side * 7 * s, y: me.y - 2 * s };
      await animate(420, g, t => { b.x = lerp(fx0, land.x, t); b.y = lerp(fy0, land.y, t * t); });
      fx.burst(land.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 260);
      fx.star(land.x, land.y - 2 * s, 260);
      pulse(me, 'stretch');
      p.variant = 'hiss';
      await say(g, 'Oops!', 1000);
      // She taps it, and the stone flakes away.
      p.variant = null;
      p.eyes = 'down';
      if (side > 0) p.armR = 'down'; else p.armL = 'down';
      setShape(me, 'squash');
      await wait(450, g);
      crumble(land.x, land.y, s * 0.5);
      b.stone = false; b.perched = false;
      setShape(me, 'normal');
      Object.assign(p, { armL: 'side', armR: 'side', eyes: side > 0 ? 'right' : 'left' });
      await wait(200, g);
      // And off it flutters.
      const x1 = land.x, y1 = land.y;
      const go = animate(1600, g, t => {
        b.x = x1 + side * 46 * s * t + Math.sin(t * 10) * 2 * s;
        b.y = y1 - 34 * s * t + Math.sin(t * 15) * 2 * s;
        b.alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
      });
      go.catch(() => {});
      await wait(300, g);
      await wave(g);
      await go;
    } finally {
      if (b) props.delete(b);
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
      setShape(me, 'normal');
    }
    await wait(200, g);
  },
};
