// Fire, for Ares's moves: his fire's colors, a flickering flame, a ball of fire, a fire bolt, the
// ground burning and a pillar of fire. Not an ability itself.
//
// The colors come from letters I, O, A, C and Z (white-hot to deep red) in the colors of the
// outfit it wears (its own skin's "colors") or its palette, so each of Ares's outfits burns its
// own way (the Shadow of War's embers, the Emperor's violet); without them it's plain fire.

import { clockNow } from '../clock.js';
import { clamp, rand, pick } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

// Whether the letters of its palette mean what they mean here. Not in a companion somebody painted (its group
// is "Yours", or none while it's being made): there they're just the colors of the drawing, in the order they
// were picked, and an A in it is no color for a flame.
export const knowsLetters = ({ group }) => !!group && group !== 'Yours';
// The color its look gives letter k: from its own skin's "colors" or its palette; null if neither
// has it. (Letters only some outfits have stay out of the palette: there they'd change how the
// shared skins shade the rest.)
export const letterColor = (me, k) => (knowsLetters(me.design) && (me.design.skins?.[me.look.key]?.colors?.[k] || me.design.body.palette?.[k])
  ? me.look.color('@' + k, 0, 0, 0) : null);

const LETTERS = ['I', 'O', 'A', 'C', 'Z'], PLAIN = ['#FFF3B0', '#FFD54A', '#FFA024', '#F2541B', '#B8240E'];
export const fireOf = me => LETTERS.map((k, i) => letterColor(me, k) || PLAIN[i]);

// A flickering flame color for cell (c, r) at now: k (0 white-hot .. 4 deep red) and a flicker of
// one step either way.
export const flame = (fire, c, r, now, k = 1) => fire[clamp(Math.round(k + Math.sin(c * 1.7 + r * 2.3 + now / 70)), 0, fire.length - 1)];

// A ball of fire of radius r around (0, 0), white-hot in the middle.
export function ballPx(r, fire, now) {
  const px = [], R = Math.ceil(r);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y) / (r + 0.01);
    if (d <= 1.05) px.push([x, y, d < 0.45 ? fire[0] : flame(fire, x, y, now, d < 0.8 ? 1 : 2.4)]);
  }
  return px;
}

// A fire bolt pointing up, its tip at (0, 0): `len` long, a white-hot head and a burning body `w`
// wide that tapers to its tail.
export function boltPx(fire, now, len = 5, w = 1) {
  const px = [];
  for (let r = 0; r < len; r++) {
    const k = r / (len - 1), half = r === 0 ? 0 : Math.round((w - 1) / 2 * (1 - k * k));
    for (let c = -half; c <= half; c++) px.push([c, r, r < 2 && !c ? fire[0] : flame(fire, c, r, now, 0.6 + k * 2.6 + Math.abs(c) * 0.6)]);
  }
  return px;
}

// Pixels of flame standing on the ground at (0, 0) in `cols` columns of the given heights, from a
// hot root to flickering tips.
function tonguesPx(cols, fire, now) {
  const px = [];
  for (const [c, h] of cols) {
    const n = Math.round(h);
    for (let r = 0; r < n; r++) px.push([c, -1 - r, flame(fire, c, r, now, 0.8 + 2.6 * (r / Math.max(1, n)) + (r === 0 ? 0.6 : 0))]);
  }
  return px;
}

// The ground burning at (x, y) (the surface): little tongues of flame `wide` of its pixels either
// side, up to `tall` high, flickering and dying down over `life` ms (after `delay`). Drawn in
// front of everyone.
export function burning(me, x, y, fire, { wide = 3, tall = 3, life = 1100, delay = 0 } = {}) {
  const s = me.s, t0 = clockNow() + delay;
  const tongues = Array.from({ length: wide * 2 + 1 }, (_, i) => ({ c: i - wide, h: rand(0.5, 1) * tall * (1 - Math.abs(i - wide) / (wide + 1) * 0.6), ph: rand(0, 6) }));
  const prop = { kind: 'burning', owner: me, alpha: 1, drawFront(now) {
    const k = (now - t0) / life;
    if (k < 0) return;
    if (k >= 1) { props.delete(prop); return; }
    const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    blit(tonguesPx(tongues.map(({ c, h, ph }) => [c, h * fade * (0.7 + 0.3 * Math.sin(now / 55 + ph))]), fire, now), x - s / 2, y, s, now, null);
    if (Math.random() < 0.25 * fade) fx.emit({ kind: 'square', x: x + rand(-wide, wide) * s, y: y - rand(1, tall) * s, vx: rand(-2, 2) * s, vy: -rand(6, 12) * s,
      life: rand(250, 420), size: rand(0.3, 0.55), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
  } };
  props.add(prop);
  return prop;
}

// A pillar of fire bursting up out of the ground at (x, y): `w` of its pixels either side of the
// middle and `h` high, roaring up at once and sinking back over `ms`, sparks flying off its top.
export function pillar(me, x, y, fire, { w = 2, h = 14, ms = 650 } = {}) {
  const s = me.s, t0 = clockNow();
  const prop = { kind: 'pillar', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    const k = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 0.8), cols = [];
    for (let c = -w; c <= w; c++) {
      const edge = Math.abs(c) / (w + 0.5);
      cols.push([c, h * k * (1 - edge * edge * 0.55) * (0.85 + 0.15 * Math.sin(now / 45 + c * 2))]);
    }
    blit(tonguesPx(cols, fire, now).map(([c, r, col]) => [c, r, Math.abs(c) < w * 0.5 && r > -h * k * 0.6 ? fire[0] : col]), x - s / 2, y, s, now, null);
    if (Math.random() < 0.7 * k) fx.emit({ kind: 'square', x: x + rand(-w, w) * s, y: y - h * k * rand(0.6, 1) * s, vx: rand(-6, 6) * s, vy: -rand(8, 20) * s, g: 10 * s,
      life: rand(300, 520), size: rand(0.35, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
  } };
  props.add(prop);
  return prop;
}
