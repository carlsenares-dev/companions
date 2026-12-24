// More of it (Gopher): there is never only one of a Go gopher. The others are it as it looks now, in its skin and its
// hat, only drawn, never companions: they stand on its surface beside it, look out of a hole there, or are up in the
// air. Not an ability itself (handalong.js, afteryou.js, lastminute.js, seesaw.js).

import { animate, clamp, easeOut, easeInOut, isCurrent, rand } from '../core.js';
import { makeCompanion, drawCompanion, morph, setShape } from '../companion.js';
import { props, clearProps } from '../stage.js';
import * as fx from '../particles.js';
import { moundOf, crumbs } from './burrow.js';
import { turnTo } from './jump.js';

export const POP = ['#FFFFFF', '#E9F8FD', '#BDE9F7'];
export const PEEK = 0.5;         // how far down one in a hole is that looks out (up to its nose)

// The others, while the move runs. at(): the point their places count from, on screen (where it stands itself, unless
// they stand somewhere else); null when that's gone, and nobody is drawn.
//   const f = folk.add({ x, up, view: 1, eyes });   x: its pixels from there, up: over the ground; view: side-on that way, 0 facing you
//   f.c    the drawn one: its pose, rot and sink can be changed as a companion's
//   f.g    a run token for it, so it can speak: say(f.g, ...)
//   folk.done()    in the move's `finally`
export function folkOf(g, { at = () => ({ x: g.me.x, y: g.me.y }) } = {}) {
  const me = g.me, list = [];
  const prop = { kind: 'gophers', owner: me, list, draw(now) {
    const o = at();
    for (const f of list) {
      const { c } = f;
      c.alpha = o && f.on ? f.alpha : 0;
      if (o) Object.assign(c, { x: o.x + f.x * c.s, y: o.y, look: me.look, outfit: me.outfit, evil: me.evil });
      c.jump = f.up * c.s;
      if (f.mound) Object.assign(f.mound, { x: c.x, y: c.y, w: o ? f.wide : 0 });
      morph(c, now);
      if (f.on) drawCompanion(c, now);
    }
  } };
  props.add(prop);
  return {
    list, prop,
    add({ x = 0, up = 0, view = 0, eyes = 'center', on = true, s = me.s } = {}) {
      const c = makeCompanion(me.design, s), o = at() || me;
      const f = { c, x, up, on, alpha: 1, mound: null, wide: 0, g: { me: c, get n() { return isCurrent(g) ? c.gen : -1; } } };
      Object.assign(c, { x: o.x + x * s, y: o.y, look: me.look, outfit: me.outfit });
      turnTo(c, view);
      c.pose.eyes = eyes;
      list.push(f);
      return f;
    },
    // It's there, or gone, with a pop.
    pop(f, on = true) {
      f.on = on;
      fx.burst(f.c.x, f.c.y - f.c.jump - (1 - f.c.sink) * 6 * f.c.s, f.c.s, POP, 12, 8, 0, 380);
    },
    // Its head comes up out of a hole in the ground (or down to `to`: how far it stays in there), and goes away again.
    async up(gg, f, { to = PEEK, ms = 220 } = {}) {
      const { c } = f;
      if (!f.mound) { f.mound = moundOf(me); Object.assign(f.mound, { rows: 2, crater: true }); }
      Object.assign(c, { sink: 1 }); f.on = true;
      crumbs(c.x, c.y, c.s, 5, 0.7);
      await animate(ms, gg, t => { c.sink = 1 - (1 - to) * easeOut(t); f.wide = (c.shape.bw + 2) * Math.min(1, t * 2); });
    },
    async down(gg, f, ms = 170) {
      const { c } = f, from = c.sink, w = f.wide;
      await animate(ms, gg, t => { c.sink = from + (1 - from) * t; f.wide = w * (1 - Math.max(0, t * 2 - 1)); });
      f.on = false; f.wide = 0;
    },
    done() {
      props.delete(prop);
      for (const f of list) { if (f.mound) props.delete(f.mound); f.on = false; clearProps(f.c); f.c.gen++; }
    },
  };
}

// f jumps to { x, up }, `high` over the higher end.
export async function leapTo(gg, f, { x = f.x, up = f.up }, { high = 8, ms = 420 } = {}) {
  const x0 = f.x, u0 = f.up, { c } = f, h = Math.max(high, high + (up - u0) * 0.5);
  Object.assign(c.pose, { armL: 'up', armR: 'up', legs: 'spread' });
  await animate(ms, gg, t => { f.x = x0 + (x - x0) * t; f.up = u0 + (up - u0) * t + 4 * h * t * (1 - t); });
  f.x = x; f.up = up;
  Object.assign(c.pose, { armL: 'side', armR: 'side', legs: 'stand' });
}
// It becomes one again: f jumps into it, pop.
export async function backIn(g, f, folk) {
  const me = g.me, x0 = f.x;
  turnTo(f.c, Math.sign(-x0));
  await animate(clamp(Math.abs(x0) * 14, 200, 460), g, t => { f.x = x0 * (1 - easeInOut(t)); f.up = 6 * 4 * t * (1 - t); });
  f.on = false;
  fx.burst(me.x, me.y - 5 * me.s, me.s, POP, 10, 8, 0, 320);
  setShape(me, 'squash');
  await animate(140, g, () => {});
  setShape(me, 'normal');
  folk?.list.splice(folk.list.indexOf(f), 1);
}
// Crumbs of something bitten off, in its colors.
export function bits(x, y, s, colors, n = 7) {
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y, vx: rand(-9, 9) * s, vy: -rand(3, 12) * s, g: 70 * s, life: rand(320, 520), size: rand(0.4, 0.8), color: colors[i % colors.length], fade: 1 });
}
