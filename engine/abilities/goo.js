// What a blob of goo needs for its moves (Dollop): melting into a puddle and welling up again, drops
// and bubbles of its own goo, and the lost things it carries about in its tummy. Not an ability itself.
//
// Its tummy is a window of 7 x 5 cells in its drawing, a letter each; pose.swap draws a thing into
// them, so it stays in there in every look and through everything it does. show(me, 'key') puts a
// thing in, findOf(me) is what's in there, thingProp(me, name) the thing on its own, out in the
// world, in the same letters, so it's the same drawing.

import { animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { clockNow } from '../clock.js';
import * as fx from '../particles.js';

// The tummy's cells, as in its design (the same letters, row by row).
const CELLS = ['0123456', '789ABCD', 'EFHIJKL', 'MNOPQRS', 'UVXZΑΒΓ'];
const EMPTY = '.......';

// The lost things, in letters of its palette.
export const FINDS = {
  duck: ['..yy...', '.oey...', '..yy..y', '.yyyyyy', '..yyyd.'],
  key: ['.yy....', 'y..y...', 'y..yyyy', '.yy.d.d', EMPTY],
  button: ['..ccc..', '.cwcwc.', '.ccccc.', '.cwcwc.', '..qqq..'],
  sock: ['...www.', '...aaa.', '...www.', '.aaaaa.', '.waaa..'],
  bone: [EMPTY, 'bb...bb', 'rbbbbbr', 'br...br', EMPTY],
};
const NONE = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];

export const findOf = me => me.find ?? 'duck';           // (the duck is in its drawing)
export function show(me, name) {
  me.find = name;
  const art = FINDS[name] || NONE;
  me.pose.swap = Object.fromEntries(CELLS.flatMap((row, r) => [...row].map((ch, c) => [ch, art[r][c] === '.' ? 'u' : art[r][c]])));
}

// Where its tummy and its mouth are on screen.
export const tummy = me => pointOf(me, [me.view === 'side' ? 6 : 7, 10]);
export const mouth = me => pointOf(me, [me.view === 'side' ? 13 : 6.5, 7]);

// A thing on its own: (x, y) is the middle of its bottom.
export function thingProp(me, name, at) {
  const art = FINDS[name], low = Math.max(...art.map((row, r) => (row === EMPTY ? -1 : r)));
  const px = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - low - 1, '@' + ch]])));
  const thing = { kind: 'find', owner: me, name, x: at.x, y: at.y, s: me.s, alpha: 1,
    drawFront(now) { blit(px, thing.x - thing.s / 2, thing.y, Math.max(1, Math.round(thing.s)), now, me.look); } };
  props.add(thing);
  return thing;
}

// Its size right now, without the pixel by pixel change of the engine.
export function setSize(me, bw, bh) {
  me.shape = { bw: Math.round(bw), bh: Math.round(bh), leg: 0 };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
// As a puddle and as itself: the slime is 17 by 15 and a puddle of 22 by 6, anybody else the same in proportion.
const sizes = me => { const { bw, bh } = me.shapes.normal; return { full: [bw, bh], flat: [bw * 22 / 17, Math.max(2, bh * 6 / 15)] }; };
const low = (me, h) => h < me.shapes.normal.bh * 9.5 / 15;       // so flat that it's a puddle
const between = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// Down into a puddle: it sags, wider and flatter, until it lies there with its eyes on top.
export async function melt(g, ms = 520) {
  const me = g.me, p = me.pose, { full, flat } = sizes(me);
  me.view = 'front';
  p.legs = 'none';
  await animate(ms, g, t => {
    const k = easeInOut(t), [w, h] = between(full, flat, k);
    p.variant = low(me, h) ? 'puddle' : null;
    setSize(me, w, h);
  });
}
// ...and up again, a bit too far, and settled.
export async function wellUp(g, ms = 480) {
  const me = g.me, p = me.pose, { full, flat } = sizes(me);
  me.view = 'front';
  await animate(ms, g, t => {
    const k = easeInOut(clamp(t / 0.75, 0, 1)), [w, h] = between(flat, full, k), over = t > 0.75 ? Math.sin((t - 0.75) / 0.25 * Math.PI) * 2 : 0;
    p.variant = low(me, h) ? 'puddle' : null;
    setSize(me, w - over * 0.7, h + over);
  });
  Object.assign(p, { variant: null, legs: 'stand' });
  setSize(me, ...full);
}

// Drops of its goo, or of something else in `colors` (two of them).
export function drops(me, x, y, n = 4, { spread = 6, up = 8, colors = null } = {}) {
  const s = me.s, now = clockNow();
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y, vx: rand(-spread, spread) * s, vy: -rand(up * 0.3, up) * s, g: 45 * s,
      life: rand(320, 560), size: rand(0.6, 1), color: colors ? colors[i % 3 ? 0 : 1] : me.look.color(i % 3 ? '@G' : '@h', 0, 0, now), fade: 1 });
  }
}

// A round bubble of radius r (its pixels), its film see-through, around (0, 0): of goo, or in the colors of its rim,
// its film and its shine.
export function bubblePx(r, [rim, film, shine] = ['@h', '@v', '@W']) {
  const px = [], R = Math.ceil(r);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y);
    if (d <= r + 0.35) px.push([x, y, d > r - 0.75 ? rim : film]);
  }
  if (r >= 2) px.push([-Math.round(r * 0.45), -Math.round(r * 0.45), shine]);
  if (r >= 4) px.push([-Math.round(r * 0.45) + 1, -Math.round(r * 0.45), shine], [-Math.round(r * 0.45), -Math.round(r * 0.45) + 1, shine]);
  return px;
}
