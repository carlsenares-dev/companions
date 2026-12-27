// The pictures of the huntress's last resort (moonbow.js), all in her moonlight and the silver of her bow: the crescent moon that is a bow, one
// drawing for each step it bends, the arrow of moonlight, the stags, hounds and the fawn of her hunt, and the small white flowers of the moon.
// Not an ability itself.
//
// Each is worked out once in squares, one dot of a small canvas a square, and goes on the screen enlarged: { canvas, w, h, x, y }, x and y its top left
// corner from the point it is put at, in squares. show(ctx, picture, u) draws it at the origin with squares `u` screen pixels big.
// An animal is made of rods, thick at one end and thin at the other, so any pose is a drawing of its own.

import { hash, lerp, clamp } from '../core.js';
import { blendHex } from '../color.js';
import { letterColor } from './fire.js';
import { moonOf } from './moonlight.js';

// Her silver, from the brightest to the deepest, and the glow around it all (last), in the colors of her outfit.
export function silverOf(me) {
  const light = moonOf(me), own = (k, plain) => (letterColor(me, k) || plain).slice(0, 7);
  return [light[0], blendHex(own('z', '#E2E6EF'), light[1], 0.4), blendHex(own('V', '#C9D1E2'), light[2], 0.4), blendHex(own('v', '#A2ACC3'), light[3], 0.5), light[4], light[3]].map(c => c.slice(0, 7));
}
const see = (color, alpha) => color + Math.round(alpha * 255).toString(16).padStart(2, '0');

// Squares ([column, row] and a color, by dot(x, y)) of a box as a picture. Those of one color beside each other are one rectangle.
function* pictureRows(x0, y0, w, h, dot, rows = Infinity) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0, from = 0, color = null; x <= w; x++) {
      const c = x < w ? dot(x + x0, y + y0) : null;
      if (c === color) continue;
      if (color) { ctx.fillStyle = color; ctx.fillRect(from, y, x - from, 1); }
      from = x; color = c;
    }
    if ((y + 1) % rows === 0 && y + 1 < h) yield;
  }
  return { canvas, w, h, x: x0, y: y0 };
}
const picture = (...args) => pictureRows(...args).next().value;
export function show(ctx, { canvas, w, h, x, y }, u) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, x * u, y * u, w * u, h * u);
}

// ---------- the moon ----------
// A crescent whose thick middle is at the origin, its horns behind it (to the left): `r` squares from its middle to the end of a horn, up and down, unbent. The more it is
// bent (`k`, 0 to 1), the further its horns come back and toward each other; it stays as long as it is.
const OPEN = 2.62, BENT = 3.3, THICK = 0.36;               // how far round it goes, unbent and bent (radians), and how thick it is in its middle (of r)
const CRATERS = [[-0.42, 0.55, 0.1], [-0.12, 0.62, 0.13], [0.16, 0.42, 0.075], [0.36, 0.62, 0.1], [0.02, 0.3, 0.05], [-0.62, 0.6, 0.06], [0.6, 0.55, 0.055]];   // along it, across it, how large
export function moonShape(r, k) {
  const round = lerp(OPEN, BENT, k), radius = r / Math.sin(OPEN / 2) * OPEN / round;
  // Where a horn ends (side: -1 up, 1 down).
  return { round, radius, horn: side => ({ x: radius * (Math.cos(round / 2) - 1), y: side * radius * Math.sin(round / 2) }) };
}
export function* moonPicture(r, k, silver) {
  const { round, radius } = moonShape(r, k), thick = THICK * r, wide = Math.ceil(radius + 0.35 * thick + 4), back = Math.floor(radius * (Math.cos(round / 2) - 1) - 6);
  const haze = [see(silver[5], 0.3), see(silver[5], 0.18), see(silver[5], 0.09)];
  const across = round / 2 * radius, craters = CRATERS.map(([a, b, size]) =>
    [a, b, thick * Math.cos(a * Math.PI / 2) ** 0.8, (size * r) ** 2]);
  // The moon is the only picture large enough to rasterize a few rows at a time.
  return yield* pictureRows(back, -wide, Math.ceil(0.35 * thick + 5) - back, 2 * wide + 1, (x, y) => {
    const far = Math.hypot(x + radius, y), along = Math.atan2(y, x + radius) / (round / 2), t = Math.min(1, Math.abs(along));
    const w = thick * Math.cos(t * Math.PI / 2) ** 0.8, v = (far - radius + 0.68 * w) / Math.max(0.01, w);
    // (Beside its horns and around it: its glow.)
    if (Math.abs(along) > 1 || v < 0 || v > 1 || w < 0.5) {
      const off = Math.abs(along) > 1 ? 9 : v < 0 ? (-v) * w : (v - 1) * w;
      return off < 1.6 ? haze[0] : off < 3 ? haze[1] : off < 4.6 ? haze[2] : null;
    }
    let tone = v > 0.93 ? 0 : v > 0.55 ? 0.35 : v > 0.3 ? 1.2 : v > 0.1 ? 2.1 : 3;
    for (const [a, b, deep, span] of craters) {
      const d = ((along - a) * across) ** 2 + ((v - b) * deep) ** 2;
      if (d < span) tone += d > 0.72 ** 2 * span ? ((v - b) < -0.02 ? 0.2 : 1.2) : 0.9;
    }
    return silver[clamp(Math.floor(tone + 0.75 * hash(x, y, 11)), 0, 3)];
  }, 24);
}

// ---------- the arrow ----------
// Pointing right, its tip at the origin: its head, and its shaft, `long` squares, with its feathers at the end.
export function* arrowPictures(pictures, long, silver) {
  const haze = (d, n) => (d < n * 0.5 ? see(silver[5], 0.34) : d < n ? see(silver[5], 0.16) : null);
  // (Its head is a small crescent of its own, sharp in front, its two horns the barbs.)
  pictures.head = picture(-24, -10, 26, 21, (x, y) => {
    const a = Math.abs(y), front = -1.55 * a - 0.05 * a * a, back = -13 - 0.9 * a - (a < 2 ? 8 : 0);
    if (a <= 7.5 && x <= front && x >= back) return x > front - 2 ? silver[0] : a > 5 ? silver[1] : y > 1 ? silver[2] : silver[a < 2 ? 0 : 1];
    return a < 9 && x > back - 3 && x < front + 3 ? haze(Math.max(0, a - 6), 3) : null;
  });
  yield;
  pictures.shaft = picture(-long, -7, long - 15, 15, (x, y) => {
    const a = Math.abs(y), from = x + long;
    if (from < 26 && from >= 2 && a <= 6 && a >= 1 && a < 7 - Math.max(0, from - 20) * 0.9 && from >= 6 - a * 0.6 - 2) return (from + a) % 5 < 1.6 ? silver[3] : y < 0 ? silver[0] : silver[2];
    if (a <= 1) return y > 0 ? silver[1] : silver[0];
    return haze(a - 2, 3);
  });
  yield;
}

// ---------- the animals ----------
// A rod: from a to b, so thick there and there, and how dark (0 bright, 2 behind the others).
const rod = (a, b, ra, rb, tone = 1) => ({ a, b, ra, rb, tone });
const turned = ([x, y], angle, long) => { const a = angle * Math.PI / 180; return [x + Math.sin(a) * long, y + Math.cos(a) * long]; };    // (0 hangs down, 90 points ahead)
const leg = (from, [upper, lower], [l1, l2], thick, tone) => { const knee = turned(from, upper, l1), foot = turned(knee, lower, l2); return [rod(from, knee, thick, thick * 0.55, tone), rod(knee, foot, thick * 0.55, thick * 0.38, tone)]; };
// How the legs are in each quarter of a leap, [upper, lower] of the near and the far foreleg, and of the near and the far hind leg.
const LEAP = [
  [[78, 25], [62, 2], [-22, -48], [-36, -62]],              // off the ground,
  [[84, 78], [70, 92], [-56, -80], [-42, -64]],             // stretched out,
  [[52, 34], [34, 16], [-12, -66], [2, -50]],               // coming down,
  [[14, -70], [36, -48], [46, 2], [26, -20]],               // and its feet together under it.
];
const STAND = [[4, -2], [-4, -2], [6, -10], [-4, -16]];
const legsOf = (all, fore, hind, long, thick) => ({ far: [...leg(fore, all[1], long.fore, thick * 0.9, 2.4), ...leg(hind, all[3], long.hind, thick * 1.25, 2.4)], near: [...leg(fore, all[0], long.fore, thick, 1), ...leg(hind, all[2], long.hind, thick * 1.45, 1)] });

function stag(all) {
  const { far, near } = legsOf(all, [0.5, 1.6], [-13, 1], { fore: [7, 8.5], hind: [7.5, 9] }, 1.7), antler = (dx, tone) => [
    rod([7 + dx, -14], [3.4 + dx, -19.5], 0.75, 0.65, tone), rod([3.4 + dx, -19.5], [6 + dx, -26], 0.65, 0.4, tone), rod([5.6 + dx, -16.4], [10.4 + dx, -18.6], 0.55, 0.35, tone), rod([3.5 + dx, -20], [9.4 + dx, -22.6], 0.55, 0.35, tone), rod([4.5 + dx, -22.6], [1 + dx, -26.4], 0.5, 0.35, tone)];
  return [...antler(-3.4, 2), ...far, rod([-15.6, -2], [-18.6, -4.6], 1.3, 0.8, 0), rod([0, 0], [-7, -0.4], 4.3, 3.4), rod([-7, -0.4], [-13, 0], 3.4, 3.9), rod([1.4, -1.6], [6.6, -11.6], 3.4, 1.9), rod([5, -13], [1.4, -14.6], 0.95, 0.4),
    rod([7, -12.4], [12.6, -9.8], 2.2, 1.15), ...near, ...antler(0, 0)];
}
function hound(all) {
  const { far, near } = legsOf(all, [0.4, 1], [-12, 0.6], { fore: [5.4, 6], hind: [5.4, 6.6] }, 1.15);
  return [...far, rod([-13.6, -1], [-18, -3.4], 0.7, 0.55), rod([-18, -3.4], [-21.4, -7], 0.55, 0.35), rod([0, 0], [-5.5, -1], 3, 2), rod([-5.5, -1], [-12, 0], 1.9, 2.5), rod([1, -1], [5.2, -5.4], 2, 1.4), rod([4.6, -7], [1.2, -6.6], 0.9, 0.35, 2), rod([5.4, -6], [12, -4.4], 1.75, 0.75), ...near];
}
// (The fawn can look round: way -1.)
function fawn(all, way = 1) {
  const { far, near } = legsOf(all, [0.2, 1.2], [-7, 1], { fore: [4.6, 5], hind: [4.6, 5.4] }, 0.95), h = [2.6, -6.6], at = (x, y) => [h[0] + way * x, h[1] + y];
  return [...far, rod([-8.6, -1.4], [-10.6, -4], 1.1, 0.9, 0), rod([0, 0], [-7, 0.2], 2.7, 2.6), rod([0.6, -1], h, 1.7, 1.3), rod(at(-0.6, -1.6), at(-4, -4.4), 1.05, 0.7, 2), rod(h, at(3.4, 1.1), 2.2, 1.2), rod(at(0.4, -1.8), at(0, -6), 1.05, 0.6, 0), ...near];
}
// A stag that has sat down, like a dog.
const sitting = () => [...stag(STAND).filter(({ b, a }) => a[1] < -10 || b[1] < -10).map(q => ({ ...q, a: [q.a[0], q.a[1] - 4], b: [q.b[0], q.b[1] - 4] })),
  rod([0, 1], [1.4, 9.4], 1.4, 0.8, 2.4), rod([-10.4, 7.6], [-14.4, 6.4], 1.2, 0.7, 0), rod([0, -4], [-7.6, 5], 4.3, 4.2), rod([-7.4, 5.4], [-1.6, 6.8], 3, 1.6), rod([-2, 8.4], [2.8, 9.6], 1.1, 0.8), rod([1.4, -2], [2.8, 9.6], 1.7, 0.85)];

const FACES = { stag: [[8.2, -13.2]], hound: [[7.4, -6.6]], fawn: [[3.6, -7]], sits: [[8.2, -17.2]] };
const SPOTS = [[-1.5, -1.2], [-4, -1.6], [-6.4, -1], [-2.8, 0.4], [-5.4, 0.8], [-7.8, 0.6]];
// The rods of an animal, `k` squares to one of its parts, as a picture: bright along its back, darker below, a glow around it.
function animal(rods, k, silver, { eyes, spots = [] }) {
  const ends = rods.flatMap(({ a, b, ra, rb }) => [[a, ra], [b, rb]]), edge = (i, way) => Math.round(Math[way > 0 ? 'max' : 'min'](...ends.map(([p, r]) => (p[i] + way * r) * k))) + way * 3;
  const x0 = edge(0, -1), y0 = edge(1, -1), w = edge(0, 1) - x0 + 1, h = edge(1, 1) - y0 + 1, tones = new Float32Array(w * h).fill(-1);
  for (const { a, b, ra, rb, tone } of rods) {
    const [ax, ay, bx, by] = [...a, ...b].map(v => v * k), dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy || 1;
    const pad = Math.max(0.55, Math.max(ra, rb) * k);
    const left = Math.max(0, Math.floor(Math.min(ax, bx) - pad - x0)), right = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + pad - x0));
    const top = Math.max(0, Math.floor(Math.min(ay, by) - pad - y0)), bottom = Math.min(h - 1, Math.ceil(Math.max(ay, by) + pad - y0));
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const px = x + x0 - ax, py = y + y0 - ay, t = clamp((px * dx + py * dy) / long, 0, 1), r = Math.max(0.55, lerp(ra, rb, t) * k), across = py - dy * t;
      if ((px - dx * t) ** 2 + across ** 2 <= r * r) tones[y * w + x] = tone + (r > 1.5 ? (across > 0.35 * r ? 0.8 : across < -0.5 * r ? -0.8 : 0) : 0);
    }
  }
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? tones[y * w + x] : -1), square = ([x, y]) => `${Math.round(x * k)},${Math.round(y * k)}`, eye = new Set(eyes.map(square)), spot = new Set(spots.map(square));
  const haze = [[1, see(silver[5], 0.42)], [2, see(silver[5], 0.2)]];
  return picture(x0, y0, w, h, (X, Y) => {
    const x = X - x0, y = Y - y0, tone = at(x, y);
    if (tone >= 0) return eye.has(`${X},${Y}`) ? silver[4] : spot.has(`${X},${Y}`) ? silver[0] : silver[at(x, y - 1) < 0 && tone < 2 ? 0 : clamp(Math.round(tone), 0, 3)];
    for (const [d, color] of haze) if (at(x + d, y) >= 0 || at(x - d, y) >= 0 || at(x, y + d) >= 0 || at(x, y - d) >= 0) return color;
    return null;
  });
}
// All of them, `k` squares to a part: stag and hound in the four quarters of a leap, the fawn in them, standing and looking round, and a stag that sits.
export function* herdPictures(herd, k, silver, onlyStags = false) {
  const runners = [['stag', stag], ['hound', hound], ['fawn', fawn]];
  for (const [kind, make] of onlyStags ? runners.slice(0, 1) : runners) {
    const options = { eyes: FACES[kind], spots: kind === 'fawn' ? SPOTS : [] };
    herd[kind] = [];
    for (const legs of LEAP) { herd[kind].push(animal(make(legs), k, silver, options)); yield; }
  }
  if (onlyStags) return;
  herd.stands = animal(fawn(STAND), k, silver, { eyes: FACES.fawn, spots: SPOTS }); yield;
  herd.looks = animal(fawn(STAND, -1), k, silver, { eyes: [[1.6, -7]], spots: SPOTS }); yield;
  herd.sits = animal(sitting(), k, silver, { eyes: FACES.sits }); yield;
}
// How far below its middle its feet are, running, standing or sitting (parts).
export const FEET = { stag: 14.5, hound: 11, fawn: 10.4, sits: 10.4 };

// ---------- the flowers ----------
const FLOWERS = [
  ['.s.', '.s.', '.s.'],
  ['..w..', '.WWw.', '.WWw.', '..s..', '..s..', '..ss.'],
  ['..W.W..', '.WWWWw.', '.wWWWw.', '..wWw..', '...s...', '...s.s.', '...ss..', '...s...'],
  ['....W....', '...WWw...', '.WWWWWWw.', 'wWWWYWWWw', '..wYYYw..', '..WWwWW..', '..Ww.wW..', '....s....', '....s.s..', '....ss...', '..s.s....', '...ss....', '....s....'],
  ['.....W.....', '....WWW....', '....WWw....', 'WWWWWWwWWWW', '.wWWWYWWWw.', '..wWYYYWw..', '..WWWYwWW..', '.WWWw.wWWw.', '.WWw...wWw.', '..w..s..w..', '.....s.....', '.....s.ss..', '.....sss...', '..ss.s.....', '...sss.....', '.....s.....'],
];
// A flower of the moon as it opens, its foot at the origin.
export function* flowerPictures(pictures, silver) {
  for (const rows of FLOWERS) {
    pictures.push(picture(-(rows[0].length >> 1), 1 - rows.length, rows[0].length, rows.length, (x, y) => {
      const ch = rows[y + rows.length - 1][x + (rows[0].length >> 1)];
      return { W: silver[0], w: silver[2], Y: silver[5], s: silver[3] }[ch] ?? null;
    }));
    yield;
  }
}
