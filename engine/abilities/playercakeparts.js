// The player skins' cake (playercake.js): round and flat, iced in its baker's main color with cream running
// down. The first cut shows the layers, in its other colors, and the cherry stays to the last slice. Not an
// ability itself.
//
// Its squares are [column, row, color] from the middle of the plate's lower edge (row -1 is the lowest), a
// slice's from the middle of its own.

import { env, density, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { toLab, fromLab, mixHex, apart } from '../color.js';
import { mainColors } from '../maincolors.js';
import { blit, bounds } from '../pixels.js';
import * as fx from '../particles.js';

export const WIDE = 11;                           // half of the plate (its pixels)
export const BITES = 4;                           // and a slice is gone
const R = 9, H = 5, FLAT = 2 / 9;                 // the cake's radius and height, and how much of its top one sees
export const UP = 2;                              // how high it stands: on its plate
export const TOP = UP + Math.round(H + R * FLAT); // so high up is its top's far edge
const LONG = 10;                                  // a slice, from its tip to its back
export const MID = 3;                             // half as high as a slice is

// ---------- its colors, as something to eat ----------
const CHOCOLATE = '#7A4A32', VANILLA = '#FFDF9A', CARAMEL = '#DDA868', ROSE = '#F6A6B2', CREAM = '#FFF9EE', CREAM_ = '#EADAC2';
// Something to eat in about that color: chocolate, vanilla or caramel for one without much color, else a pastel.
export function tasty(hex) {
  const [L, a, b] = toLab(hex), C = Math.hypot(a, b), hue = Math.atan2(b, a) * 180 / Math.PI;
  if (C < 0.035) return L < 0.5 ? CHOCOLATE : L > 0.8 ? VANILLA : CARAMEL;
  if (hue > 25 && hue < 95 && L < 0.55 && C < 0.12) return CHOCOLATE;
  const k = Math.min(0.13, Math.max(0.085, C)) / C;
  return fromLab([Math.min(0.86, Math.max(0.72, L)), a * k, b * k]);
}
// { icing, one, two (its layers), cream, shade }: from what its baker wears just now.
export function flavorsOf(me) {
  const look = me.look, design = look.design || me.design, m = mainColors(design), list = [];
  const add = hex => { if (hex && list.every(o => apart(o, hex) > 0.1)) list.push(hex); };
  for (const k of [m.main, m.bright, m.second]) {
    const now = k && look.color('@' + k, 0, 0, clockNow()), hex = /^#[\da-f]{6}$/i.test(now) ? now : k && design.body.palette?.[k];
    if (hex) add(tasty(hex));
  }
  for (const hex of [VANILLA, ROSE, CHOCOLATE, CARAMEL]) add(hex);
  return { icing: list[0], one: list[1], two: list[2], cream: CREAM, shade: CREAM_ };
}
const layerOf = (f, t) => (t < 1 ? f.icing : t < 2 ? f.one : t < 3 ? f.cream : f.two);     // (t: how far below its top)

// ---------- its drawings ----------
const drawing = (rows, colors, ox, oy) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[ox + c, oy + r, colors[ch]]])));
const cherry = (c, r) => drawing(['...g', '..g.', '.rr.', 'rhrr', 'rrrd', '.rd.'], { g: '#5E8C3A', r: '#D8344A', h: '#FF9AA2', d: '#A81F38' }, c, r);
export const CHERRY = cherry(-2, -6);
const PLATE = (() => {
  const px = [], line = (r, half, color) => { for (let c = -half; c < half; c++) px.push([c, r, color(c)]); };
  line(-3, WIDE - 3, () => '#F2F6FA'); line(-2, WIDE, c => (c < WIDE - 5 ? '#DCE5EE' : '#C3D0DE'));
  line(-1, WIDE - 4, c => (c < 3 ? '#B2C1D0' : '#96A7B9'));
  return px;
})();

const DRIP = [1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 1, 2, 2, 1, 1, 3, 1];     // (how far the cream runs down, column by column)
const turn = a => a - Math.floor(a);
// The cake, seen a little from above, with `gone` of `of` slices taken: the first from the front, then one from each
// side by turns; the last one, on `side` of the plate (1 right, -1 left), shows its cut side.
function draw(f, gone, of, side) {
  const px = [], first = gone === of - 1 ? 0.25 + 1 / of : -0.5 / of - Math.floor(gone / 2) / of, from = side > 0 ? first : -first - gone / of;
  const cut = (x, z) => gone > 0 && turn(Math.atan2(x, z) / (2 * Math.PI) - from) < gone / of;
  const seen = (x, y) => {                                   // what the eye meets there first
    for (let z = R; z >= -R; z -= 0.05) {
      const h = y + z * FLAT, r = Math.hypot(x, z);
      if (h >= 0 && h <= H && r <= R && !cut(x, z)) return { on: h > H - 0.05 * FLAT - 0.02 ? 'top' : r > R - 0.3 ? 'side' : 'cut', r, x, z, down: H - h };
    }
    return null;
  };
  for (let r = 0; r < H + 2 * R * FLAT + 1; r++) for (let c = -R; c < R; c++) {
    const q = seen(c + 0.5, r + 0.5 - R * FLAT);
    if (!q) continue;
    let color;
    if (q.on === 'top') color = q.r <= R - 1.5 ? f.icing : q.z > 0 || (c & 1) ? f.cream : f.shade;
    else if (q.on === 'side') color = q.down < DRIP[c + R] ? f.cream : c >= R - 3 ? mixHex(f.icing, 0.86) : c < 2 - R ? mixHex(f.icing, 1.25) : f.icing;
    else color = q.x < 0 ? layerOf(f, q.down) : mixHex(layerOf(f, q.down), 0.9);
    px.push([c, -r - UP, color]);
  }
  return px;
}
const kept = new WeakMap();                       // its colors -> the drawings made of it so far
function once(f, key, make) {
  if (!kept.has(f)) kept.set(f, new Map());
  const made = kept.get(f);
  if (!made.has(key)) made.set(key, make());
  return made.get(key);
}
// With the plate, and with its cherry on top (or `bare`); all of it gone: just the plate.
export const cakeArt = (f, gone, of, { bare = false, side = 1 } = {}) => once(f, `${gone}/${of}${bare}${side}`, () => [...PLATE, ...(gone < of ? draw(f, gone, of, side) : []), ...(bare || gone >= of ? [] : topped(gone, of, side))]);
const topped = (gone, of, side) => cherry(gone === of - 1 ? 4 * side - 2 : -2, -TOP - 4);
// A slice, its cut side to us and its tip where it is eaten: that way it points to the left (face 1: whoever eats it looks
// right) or to the right (-1). bites: how many are gone. half: only the half at its tip (1) or at its back (2), as it is cut in two.
export const sliceArt = (f, bites = 0, face = 1, half = 0) => once(f, `s${bites}${face}${half}`, () => {
  const px = [], c0 = half === 2 ? LONG / 2 : 0, c1 = half === 1 ? LONG / 2 : LONG, shift = -Math.floor((c0 + c1) / 2), back = LONG - 1;
  const put = (c, r, color) => { const x = c - c0; if (c >= c0 && c < c1 && x >= eaten(bites) + (bites && (r + bites) % 3 === 0 ? 1 : 0)) px.push([face > 0 ? c + shift : -1 - c - shift, r, color]); };
  for (let r = 0; r < H; r++) for (let c = 0; c < back; c++) put(c, r - H, layerOf(f, r + 0.5));
  for (let r = 0; r < H; r++) put(back, r - H, r < 2 ? f.cream : mixHex(f.icing, 0.86));
  for (let c = 2; c <= back; c++) put(c, -H - 1, c > back - 2 ? f.cream : f.icing);      // (its top, seen a little from above: a wedge)
  for (let c = 5; c <= back; c++) put(c, -H - 2, c === back ? f.cream : f.icing);
  return px;
});
const eaten = bites => Math.round(bites * LONG / BITES);
// How far its tip is from its middle, as it is now (its pixels).
export const tipOf = (bites, half = 0) => (half ? LONG / 4 : LONG / 2) - eaten(bites);

// Draws one of them with its (0, 0) at a screen point: turned by rot around the middle of its lower edge (`high`: so far
// above that), `wide` and `tall` times as big, faint by alpha.
const spare = document.createElement('canvas'), pen = spare.getContext('2d');
export function show(px, x, y, s, { rot = 0, wide = 1, tall = 1, alpha = 1, high = 0 } = {}) {
  const ctx = env.ctx, now = clockNow();
  if (!px.length || alpha <= 0 || wide <= 0 || tall <= 0) return;
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  if (!rot && wide === 1 && tall === 1) blit(px, x, y, s, now, null);
  else {
    const { c0, c1, r0, r1 } = bounds(px), w = (c1 - c0 + 1) * s, h = (r1 - r0 + 1) * s, dpr = density();
    spare.width = Math.ceil(w * dpr); spare.height = Math.ceil(h * dpr);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, w, h);
    blit(px, -c0 * s, -r0 * s, s, now, null, null, pen);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y) - high * s); ctx.rotate(rot); ctx.scale(wide, tall);
    ctx.imageSmoothingEnabled = !!rot;
    ctx.drawImage(spare, c0 * s, (r0 + high) * s, w, h);
    ctx.restore();
  }
  ctx.globalAlpha = a;
}

// Crumbs in its colors, from a bite or a cut.
export function crumbs(f, x, y, s, n = 5, up = 9) {
  const colors = [f.one, f.cream, f.two, f.icing];
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y: y + rand(-2, 2) * s, vx: rand(-9, 9) * s, vy: -rand(0.4, 1) * up * s, g: 55 * s, life: rand(300, 520), size: rand(0.45, 0.8), color: colors[k % 4], fade: 1 });
}
