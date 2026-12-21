// Curling up into a ball, the way a hedgehog does when something startles it: side-on, it tucks its
// head and feet in and is a round ball of spines (its design's "ball" look, at its own size, on the
// ground), and back out again, its nose and eyes peeking out first (its "peek" look) before it
// unrolls with a little shake. Not an ability itself: what its rolling, its fright and its naps
// share. Something it carries on its spines falls off as it curls (dropLoad: snack.js).

import { wait, animate, rand, pick } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { dropLoad } from './snack.js';

// Its ball's radius, its pixels (what it rolls on).
export const ballRadius = me => me.design.body.side.variants.ball.art.length / 2;

// Little bits of spine-tip color flicking off as it bristles.
function bristle(me, n = 6) {
  const s = me.s, colors = [me.look.color('@s', 0, 0, 0), me.look.color('@S', 0, 0, 0)];
  const r = ballRadius(me) * s, cx = me.x, cy = me.y - me.jump - r;
  for (let i = 0; i < n; i++) {
    const a = rand(-Math.PI, 0);
    fx.emit({ kind: 'square', x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: Math.cos(a) * rand(6, 10) * s, vy: Math.sin(a) * rand(6, 10) * s,
      life: rand(180, 280), size: 0.4, color: pick(colors), fade: 0.9 });
  }
}

// Into its ball, facing `face`. quick: in a fright.
export async function curlUp(g, face = g.me.face, { quick = false } = {}) {
  const me = g.me, p = me.pose, art = me.design.body.side.variants.ball.art;
  dropLoad(me);
  setShape(me, 'side', 'side', face);
  await wait(quick ? 60 : 220, g);
  pulse(me, 'sideSquash');
  await wait(quick ? 40 : 90, g);
  Object.assign(p, { variant: 'ball', legs: 'none', armL: 'none', armR: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);
  bristle(me, quick ? 9 : 5);
  await wait(quick ? 120 : 260, g);
}

// A tremble, curled up tight (still frightened).
export async function tremble(g, ms = 500) {
  const me = g.me;
  me.rotAround = 'center';
  try { await animate(ms, g, t => { me.rot = 0.07 * Math.sin(t * ms / 18); }); } finally { me.rot = 0; me.rotAround = 'feet'; }
}

// Back out: it peeks out for `peek` ms first (blinking), then unrolls onto its feet with a shake,
// side-on.
export async function uncurl(g, { peek = 650 } = {}) {
  const me = g.me, p = me.pose;
  if (peek) {
    p.variant = 'peek';
    p.eyes = 'center';
    await wait(peek * 0.6, g);
    p.blink = true; await wait(110, g); p.blink = false;
    await wait(peek * 0.4, g);
  }
  Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
  setShape(me, 'side', 'side', me.face);
  snapShape(me);
  pulse(me, 'sideSquash');
  me.rotAround = 'feet';
  try { await animate(300, g, t => { me.rot = 0.08 * Math.sin(t * 4 * Math.PI) * (1 - t); }); } finally { me.rot = 0; }
}
