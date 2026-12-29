// Hearts and roses, for Aphrodite's moves: the colors of her love, hearts big and small (one that
// floats up and fades, or one to move about and make beat), rose petals drifting down, a swoon
// (little hearts circling over someone smitten) and a smitten pest floating away. Not an ability
// itself.
//
// The colors come from letters I, Q, A and C (white-hot, pale, main, deep) in the colors of the
// outfit she wears (its own skin's "colors") or her palette, so each outfit loves its own way (the
// sea-born's sea-foam, Urania's starlight); without them it's rose pink. The petals are her roses'
// own colors (R, r), so they follow her skin.

import { rand, pick, animate, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { letterColor } from './fire.js';

const LETTERS = ['I', 'Q', 'A', 'C'], PLAIN = ['#FFFFFF', '#FFD3E1', '#FF6F96', '#D93D6E'];
// Her love's colors: [white-hot, pale, main, deep].
export const loveOf = me => LETTERS.map((k, i) => letterColor(me, k) || PLAIN[i]);
// Her roses' colors (petals): light, main, deep.
export const petalsOf = me => {
  const R = letterColor(me, 'R') || PLAIN[2], r = letterColor(me, 'r') || PLAIN[3];
  return [loveOf(me)[1], R, r];
};

// Hearts from small to big: rows of letters (a: its color, q: a shine, c: its shade), and the
// point that sits at its (x, y), its middle.
const SHAPES = [
  ['a.a', 'aaa', '.a.'],
  ['.a.a.', 'aqaaa', '.aac.', '..c..'],
  ['.aa.aa.', 'aqqaaaa', 'aqaaaac', '.aaaac.', '..aac..', '...c...'],
  ['.aaa.aaa.', 'aqqaaaaaa', 'aqaaaaaac', 'aaaaaaaac', '.aaaaaac.', '..aaaac..', '...aac...', '....c....'],
];
const SIZED = SHAPES.map(rows => ({
  w: rows[0].length, h: rows.length,
  cells: rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]]))),
}));
export const HEARTS = SIZED.length;

// A heart's pixels around its middle, in colors [shine, color, shade], cached by them.
const cache = new Map();
export function heartPx(size, [shine, color, shade]) {
  const key = `${size}${shine}${color}${shade}`;
  if (!cache.has(key)) {
    const { w, h, cells } = SIZED[Math.max(0, Math.min(HEARTS - 1, size))];
    cache.set(key, cells.map(([c, r, ch]) => [c - Math.floor(w / 2), r - Math.floor(h / 2), ch === 'q' ? shine : ch === 'c' ? shade : color]));
  }
  return cache.get(key);
}

// A heart in her love's colors (or a darker one: deep), for one size.
export const heartColors = (me, deep = false) => { const [w, p, a, c] = loveOf(me); return deep ? [a, c, c] : [w === '#FFFFFF' ? p : w, a, c]; };

// A heart that floats up from (x, y) and fades, drifting a little: size 0..3, in her colors.
export function floatHeart(me, x, y, { size = 1, vx = rand(-2, 2), vy = -rand(6, 10), life = rand(900, 1300), colors = heartColors(me) } = {}) {
  const s = me.s, art = heartPx(size, colors), k = Math.max(1, Math.round(s * 0.6));
  fx.emit({ kind: 'sprite', art, x, y, vx: vx * s, vy: vy * s, life, scale: k });
}

// A few hearts bursting out of (x, y) every way, small and big.
export function heartBurst(me, x, y, n = 6, speed = 12) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand(-0.3, 0.3), v = rand(0.5, 1) * speed;
    floatHeart(me, x, y, { size: k % 3 === 0 ? 1 : 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 4, life: rand(600, 900) });
  }
}

// A heart as a prop, drawn in front of everyone: its middle at (x, y), `size` 0..3, in her colors;
// beating (beat: ms a beat, 0 for none) by a size up now and then. Move it, change its size, fade
// it with alpha (the stage draws it so).
export function heartProp(me, { x = me.x, y = me.y, size = 1, beat = 0, colors = heartColors(me), pixel = 0.8 } = {}) {
  const prop = { kind: 'heart', owner: me, x, y, size, beat, alpha: 1, colors };
  prop.drawFront = now => {
    const up = prop.beat && (now % prop.beat) < prop.beat * 0.22 ? 1 : 0;
    blit(heartPx(Math.round(prop.size) + up, prop.colors), prop.x, prop.y, Math.max(1, Math.round(me.s * pixel)), now, null);
  };
  props.add(prop);
  return prop;
}

// Rose petals drifting down from around (x, y), up to `r` of her pixels away, fluttering.
export function petals(me, x, y, n = 6, r = 4, colors = petalsOf(me)) {
  const s = me.s;
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: x + rand(-r, r) * s, y: y + rand(-r / 2, r / 2) * s, vx: rand(-4, 4) * s, vy: rand(-3, 1) * s, g: rand(5, 9) * s,
      life: rand(900, 1500), size: rand(0.5, 0.8), color: pick(colors), wobble: true, fade: 0.95 });
  }
}

// Just over a pest's head, where hearts circle it: in a duel over the other companion's head (unless
// the blow missed it), `up` of her pixels above.
export function overHead(mite, s, up = 2) {
  const foe = mite.foe?.bbox && mite.mode !== 'off' ? mite.foe : null;
  return foe ? { x: foe.x, y: foe.bbox.t - up * s } : { x: mite.x, y: mite.y - (up + 4) * s };
}

// A smitten pest floats up off the ground, rocking, little hearts streaming from it, up and away
// until it's gone (its `swoon` fading with it). fn(t) runs alongside (she waves it goodbye). Cut
// short, it's finished off.
export async function floatAway(g, me, mite, { swoon = null, fn = () => {} } = {}) {
  const s = me.s, x0 = mite.x, y0 = mite.y;
  mite.ledge = null;
  try {
    await animate(1900, g, t => {
      mite.y = y0 - easeInOut(t) * 46 * s;
      mite.x = x0 + Math.sin(t * Math.PI * 3) * 3 * s;
      mite.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      if (swoon) swoon.alpha = mite.alpha;
      if (Math.random() < 0.1) floatHeart(me, mite.x + rand(-2, 2) * s, mite.y - 2 * s, { size: 0, vy: -rand(3, 6) });
      fn(t);
    });
    mite.alive = false; props.delete(mite);
  } finally { killMite(mite); }
}

// Little hearts circling over someone smitten: around `at()` (read every frame), `r` of her pixels
// across, drawn in front of everyone. Fade it with alpha; take it away with props.delete.
export function swoon(me, at, { n = 3, r = 5, colors = heartColors(me) } = {}) {
  const prop = { kind: 'swoon', owner: me, alpha: 1 };
  const art = heartPx(0, colors);
  prop.drawFront = now => {
    const q = at(), s = Math.max(1, Math.round(me.s * 0.7));
    for (let k = 0; k < n; k++) {
      const a = now / 380 + (k / n) * Math.PI * 2;
      blit(art, q.x + Math.cos(a) * r * me.s, q.y + Math.sin(a) * r * 0.35 * me.s, s, now, null);
    }
  };
  props.add(prop);
  return prop;
}
