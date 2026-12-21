// Changing form in a puff of smoke, like a bat that is secretly a vampire. A design draws each
// form as a look (one of its variants, front and side, like "vampire"); the companion keeps the
// form it's in (pose.form, null for the design's own drawing) through everything it does, every
// engine move and skin, until it changes again. Its abilities ask formOf(me) which one it's in.

import { rand, wait } from '../core.js';
import { pulse } from '../companion.js';
import * as fx from '../particles.js';

export const formOf = me => me.pose.form || null;

// Smoke in its own colors: a dusky purple-gray, or red while it's evil.
const SMOKE = ['#8F86A6', '#B9B1CB', '#6E6585', '#DDD7E8'];
const EVIL_SMOKE = ['#8E1B2C', '#C23A4B', '#5A1420', '#E6A3AD'];

// A puff of smoke over its whole body, rising and spreading.
export function smoke(me, n = 18) {
  const s = me.s, h = (me.shape.bh + me.shape.leg) * s, colors = me.evil ? EVIL_SMOKE : SMOKE;
  const x = me.x, y = me.y - me.jump + me.bob - h / 2;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), v = rand(3, 10) * s;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * rand(0, 4) * s, y: y + Math.sin(a) * rand(0, 5) * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - rand(2, 6) * s,
      life: rand(380, 620), size: rand(0.7, 1.3), color: colors[i % colors.length], shrink: true, fade: 0.85 });
  }
  fx.puff(x, y, s, colors[1]);
}

// Into `form` (null: its own drawing): the smoke puffs up, it changes inside it, and it comes out
// with a little bounce. Nothing happens if it's in that form already. Returns whether it changed.
export async function shift(g, form) {
  const me = g.me;
  if (formOf(me) === (form || null)) return false;
  const side = me.view === 'side';
  smoke(me);
  pulse(me, side ? 'sideSquash' : 'squash');
  await wait(90, g);
  me.pose.form = form || null;
  smoke(me, 8);
  if (!side) pulse(me, 'stretch');
  await wait(220, g);
  return true;
}
