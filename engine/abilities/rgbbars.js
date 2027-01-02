// RGB's three subpixels on their own, for the moves that take them apart (RGB): each bar is drawn
// from the drawing it wears now (its outfit too), in its own colors or in the color it makes with
// another (red and green make yellow, green and blue cyan, red and blue magenta, all three white),
// with its own little eyes, wherever its move puts it, squashed or stretched as it hops and turned
// as it flips. Bars of one mix glow together, and huddled up all three are one pixel (the design's
// "pixel" look). Not an ability itself.
//
//   const t = trio(me);              // it comes apart into its bars (it isn't drawn meanwhile)
//   await hop(g, t.bars[1], -3);     // a bar hops to 3 of its pixels left of the middle
//   t.end();                         // it's one again
//
// A bar: { dx, up } (its bottom middle, in its pixels from where the companion stands: up is above
// its feet), or { x, y, s } on screen when it's `free` (on its way somewhere), and k (squash steps:
// + wider and lower), rot (turned, radians), mix (null, 'yellow', 'cyan', 'magenta' or 'white'), glow (0..1), eyes
// ('open', 'left', 'right', 'up', 'down', 'wide', 'shut', 'cross'), alpha.

import { env, animate, lerp, clamp } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { rigOf } from '../companion.js';
import { evilLook } from '../skins.js';
import { inkAt, inked } from '../ink.js';
import { dim } from './sleepmode.js';

const N = 3;
export const W = 4;              // a bar's width, its pixels
const GAP = 1;                   // between two bars standing together
const EYES = [0, 2], EYE_ROW = 3;
// Which of the drawing's columns show in a bar squashed wider or stretched narrower, so its mouth stays between its eyes.
const COLUMNS = { 3: [0, 1, 3], 5: [0, 1, 2, 2, 3], 6: [0, 1, 1, 2, 2, 3] };

// Each bar's letters (light, main, dark, darkest), and the letters of the colors they make together.
const OWN = [['r', 'R', 'q', 'Q'], ['g', 'G', 'f', 'F'], ['u', 'U', 'v', 'V']];
const MIXES = { yellow: ['y', 'Y', 'j', 'J'], cyan: ['c', 'C', 'n', 'N'], magenta: ['a', 'A', 'o', 'O'], white: ['w', 'W', 's', 'S'] };

// Bar i's own color, and the color of a mix, in a look (its main shade).
export const barColor = (look, i, now) => look.color('@' + OWN[i][1], 0, 0, now);
export const mixColor = (look, mix, now) => look.color('@' + MIXES[mix][1], 0, 0, now);
// The color of some of their lights over each other (1 for red's, 2 for green's, 4 for blue's, added up), or a lighter shade of it.
const TOGETHER = [null, OWN[0], OWN[1], MIXES.yellow, OWN[2], MIXES.magenta, MIXES.cyan, MIXES.white];
export const lightColor = (look, lights, now, pale = false) => look.color('@' + TOGETHER[lights][pale ? 0 : 1], 0, 0, now);
export const mixLetters = (i, mix) => Object.fromEntries(OWN[i].map((k, j) => [k, MIXES[mix][j]]));

// Where bar i's middle is from the companion's middle, standing together as drawn (its pixels).
export const homeDx = (me, i) => -Math.floor(me.shapes.normal.bw / 2) + i * (W + GAP) + W / 2;
// ...and huddled up close, the gaps closed: one square.
export const huddleDx = (me, i) => homeDx(me, i) + (1 - i) * GAP;

export const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// Bar i's pixels from its top left, w by h of its pixels (resized by whole rows and columns, the
// way the rig does), its letters swapped for `mix`, with its eyes.
function barPixels(me, i, { mix, eyes, w, h }, look) {
  const { body } = look.design || me.design, { art } = body, H = art.length, col0 = i * (W + GAP);
  const swap = mix ? mixLetters(i, mix) : null;
  const px = [];
  for (let r = 0; r < h; r++) {
    const from = Math.min(H - 1, Math.floor((r + 0.5) * H / h)), row = art[from];
    for (let c = 0; c < w; c++) {
      const at = col0 + (COLUMNS[w]?.[c] ?? Math.min(W - 1, Math.floor((c + 0.5) * W / w))), ch = row[at], shown = swap?.[ch] || ch;
      if (!ch || ch === '.') continue;
      px.push([c, r, '@' + shown, inked(inkAt(body, 'front', at, from), shown === ch)]);
    }
  }
  // Its eyes, where the drawing has them (scaled with it).
  const e = look.eyes || {}, white = e.white || '#FFFFFF', iris = e.iris || 'E';
  const [dx, dy] = LOOK[eyes] || [0, 0];
  const er = Math.round(EYE_ROW * h / H), top = eyes === 'wide' ? -1 : 0;
  EYES.forEach((ec0, n) => {
    const ec = COLUMNS[w]?.indexOf(ec0) ?? clamp(Math.round(ec0 * w / W), 0, w - 1);
    if (eyes === 'shut') px.push([ec, er + 1, iris]);
    else if (eyes === 'cross') px.push([ec, er + 1, iris], [ec, er + 2, iris], [ec + (n ? -1 : 1), er, iris]);   // narrowed, brows down
    else for (let r = top; r < 3; r++) px.push([clamp(ec + dx, 0, w - 1), er + dy + r, r === top ? white : iris]);
  });
  return px;
}
const LOOK = { left: [0, 0], right: [1, 0], up: [0, -1], down: [0, 1] };             // (to the left its first eye is at the edge already)
const PIXEL_LOOK = { ...LOOK, left: [-1, 0] };

// The huddled pixel's pixels from its top left (the design's "pixel" look, without its empty edge
// columns), its letters swapped by `letters` (to draw it in someone else's colors). Its eyes are
// shut happily as drawn, or open (eyes: 'open', 'left', 'right', 'up'), big like Bit's.
function pixelPixels(me, look, letters, eyes) {
  const { body } = look.design || me.design, art = (body.variants?.pixel || me.design.body.variants.pixel).art, px = [];
  const open = eyes && eyes !== 'shut';
  art.forEach((row, r) => [...row].forEach((drawn, c) => {
    if (drawn === '.') return;
    let ch = drawn;
    if (open && r === SHUT_ROW && ch === 'm') ch = 'W';                 // (its shut eyes' lines)
    ch = letters?.[ch] || ch;
    px.push([c - 1, r, '@' + ch, inked(inkAt(body, 'front.pixel', c, r), ch === drawn)]);
  }));
  if (open) {
    const e = look.eyes || {}, [dx, dy] = PIXEL_LOOK[eyes] || [0, 0];
    for (const c0 of PIXEL_EYES) for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      px.push([c0 + c + dx, SHUT_ROW - 2 + r + dy, r === 0 && c === 0 ? e.white || '#FFFFFF' : e.iris || 'E']);
    }
  }
  return px;
}
const SHUT_ROW = 5, PIXEL_EYES = [2, 8];

// What it has on its head: the squares above its own, and how many rows that is. The bar in the middle wears it.
const NO_HAT = [];
export const WEARER = 1;
export const hatRows = (me, now) => { const { top, hatTop } = rigOf(me, now); return Math.max(0, top - hatTop); };
const hatOf = (me, now) => { const { px, top, hatTop } = rigOf(me, now); return hatTop < top ? px.filter(([, r]) => r < top) : NO_HAT; };

// A bar's place on screen (its bottom middle) and size.
function placeOf(me, b) {
  if (b.free) return { x: b.x, y: b.y, s: b.s };
  return { x: me.x + b.dx * me.s, y: me.y - me.jump - b.up * me.s, s: me.s };
}

// A soft glow around a box: a few see-through layers, wider and fainter outward.
function glow(ctx, { l, r, top, bottom, s }, color, a) {
  const base = ctx.globalAlpha;
  ctx.fillStyle = color;
  for (const [grow, alpha] of [[2, 0.14], [1, 0.24]]) {
    ctx.globalAlpha = base * a * alpha;
    const d = grow * s;
    ctx.fillRect(Math.round(l - d), Math.round(top - d), Math.round(r - l + 2 * d), Math.round(bottom - top + d));
  }
  ctx.globalAlpha = base;
}

// It comes apart into its three bars where it stood, each as it was, drawn in front of everyone.
// A bar's `fill` (0..1) lights it only from the bottom up to there, the rest dim (a level meter).
// t.pixel, when set ({ a, x, y, s, up, eyes, look, letters, glow }), draws them huddled up as one pixel.
export function trio(me) {
  const bars = Array.from({ length: N }, (_, i) => ({ i, dx: homeDx(me, i), up: 0, k: 0, rot: 0, mix: null, glow: 0, eyes: 'open', alpha: 1, fill: 1 }));
  const t = { bars, pixel: null, alpha: me.alpha };
  const prop = { kind: 'rgbBars', owner: me, bars, drawFront(now) {
    const ctx = env.ctx, base = ctx.globalAlpha, look = lookOf(me), H = me.shapes.normal.bh;
    ctx.globalAlpha = base * t.alpha;
    // The glows first: around the bars of each color, in that color.
    for (const key of [0, 1, 2, ...Object.keys(MIXES)]) {
      const lit = bars.filter(b => (b.mix ?? b.i) === key && b.glow > 0 && b.alpha > 0);
      if (!lit.length) continue;
      const box = { l: Infinity, r: -Infinity, top: Infinity, bottom: -Infinity, s: me.s };
      for (const b of lit) {
        const at = placeOf(me, b), w = (W + b.k) * at.s, h = (H - b.k) * at.s;
        Object.assign(box, { l: Math.min(box.l, at.x - w / 2), r: Math.max(box.r, at.x + w / 2), top: Math.min(box.top, at.y - h), bottom: Math.max(box.bottom, at.y), s: at.s });
      }
      glow(ctx, box, typeof key === 'number' ? barColor(look, key, now) : mixColor(look, key, now), Math.max(...lit.map(b => b.glow)));
    }
    for (const b of bars) {
      if (b.alpha <= 0) continue;
      const at = placeOf(me, b), w = W + b.k, h = H - b.k, s = at.s;
      const px = barPixels(me, b.i, { mix: b.mix, eyes: b.eyes, w, h }, look);
      // (A level meter: the rows above its level are dim.)
      const level = b.fill < 1 ? Math.round(h * (1 - b.fill)) : 0, unlit = c => dim(me.tint ? me.tint(c) : c, 1);
      const paint = (x, y) => {
        if (!level) return blit(px, x, y, s, now, look, me.tint);
        blit(px.filter(q => q[1] >= level || q[2][0] !== '@'), x, y, s, now, look, me.tint);
        blit(px.filter(q => q[1] < level && q[2][0] === '@'), x, y, s, now, look, unlit);
      };
      ctx.globalAlpha = base * t.alpha * b.alpha;
      // (The middle one has its hat on, wherever it goes. While all of it is there too, that one wears it.)
      const hat = b.i === WEARER && !me.alpha ? hatOf(me, now) : NO_HAT;
      const wear = (x, y) => { if (hat.length) blit(hat, x - homeDx(me, b.i) * s, y + (H - h) * s, s, now, look, me.tint); };
      if (!b.rot) { paint(at.x - (w * s) / 2, at.y - h * s); wear(at.x, at.y); } else {
        ctx.save();
        ctx.translate(Math.round(at.x), Math.round(at.y - (h * s) / 2)); ctx.rotate(b.rot);
        paint(-(w * s) / 2, -(h * s) / 2);
        wear(0, (h * s) / 2);
        ctx.restore();
      }
    }
    // Huddled up: one pixel (in its own colors, or in someone else's).
    const p = t.pixel;
    if (p && p.a > 0) {
      const s = p.s ?? me.s, x = p.x ?? me.x + huddleDx(me, 1) * s, y = (p.y ?? me.y - me.jump) - (p.up || 0) * s, w = 3 * W * s, pl = p.look || look;
      ctx.globalAlpha = base * t.alpha;
      if (p.glow) glow(ctx, { l: x - w / 2, r: x + w / 2, top: y - H * s, bottom: y, s }, p.glow.color, p.glow.a);
      ctx.globalAlpha = base * t.alpha * p.a;
      blit(pixelPixels(me, pl, p.letters, p.eyes), x - w / 2, y - H * s, s, now, pl, me.tint);
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  me.alpha = 0;
  t.end = () => { props.delete(prop); me.alpha = t.alpha; };
  return t;
}

// Bar b hops to dx (its pixels from the companion's middle), landing `up` high: a crouch, a spring
// in an arc `height` high (turning a whole somersault with flip: 1 or -1), and a squashed landing.
export async function hop(g, b, dx, up = 0, { height = 4, ms = 380, flip = 0 } = {}) {
  b.k = 1;
  await animate(80, g, () => {});
  const x0 = b.dx, y0 = b.up;
  if (Math.abs(dx - x0) > 0.5) b.eyes = dx > x0 ? 'right' : 'left';
  await animate(ms, g, t => {
    b.dx = lerp(x0, dx, t);
    b.up = lerp(y0, up, t) + 4 * height * t * (1 - t);
    b.k = t < 0.75 ? -1 : 0;
    b.rot = flip ? flip * 2 * Math.PI * clamp((t - 0.1) / 0.75, 0, 1) : 0;
  });
  b.rot = 0;
  b.k = 1;
  await animate(70, g, () => {});
  b.k = 0;
}
