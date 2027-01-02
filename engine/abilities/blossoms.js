// Blossoms, for Persephone's moves: the colors of her flowers, flowers that grow up out of the
// ground, bloom and wilt again (one at a time or a whole meadow), petals in the air, a stem or vine
// drawn along a curve, and thorns. Not an ability itself.
//
// The colors come from letters I, O, A, C (petals light and main, a second flower, the flower's
// heart), V, v (leaf and vine, its shade) and K (thorns) in the look she wears right now: her
// spring look blooms narcissus and crocus, her winter look (seasons.js) the pale asphodel of the
// underworld with flowers of its cold fire, and each outfit its own. Without them, spring's.

import { clockNow } from '../clock.js';
import { rand, pick, clamp } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { knowsLetters } from './fire.js';

const PLAIN = { I: '#FFFFFF', O: '#FFF1C8', A: '#F49AC0', C: '#FFD54A', V: '#6CC46A', v: '#3E8A44', K: '#E8DDB8' };
const LETTERS = Object.keys(PLAIN);
export const WITHERED = ['#8A6E46', '#6E5636', '#A8906A'];

// Its blooms' colors, by letter: from the colors of the look it wears (or `look`: its own skin's,
// or its drawing's palette; a winter look carries its own), else spring's.
export function bloomOf(me, look = me.look) {
  const d = look.design || me.design, known = knowsLetters(me.design), own = d.skins?.[look.key]?.colors || {};
  return Object.fromEntries(LETTERS.map(k => [k, known && (own[k] || d.body.palette?.[k]) ? look.color('@' + k, 0, 0, 0) : PLAIN[k]]));
}
// Its petals: light, main and the second flower's.
export const petalsOf = me => { const b = bloomOf(me); return [b.I, b.O, b.A]; };

// Pixels whose tags are already colors (a rainbow skin's hsl() too).
const RAW = { color: tag => tag };
// A color withered by k (0..1): toward dry brown.
const wither = (c, k) => (k > 0 && c[0] === '#' ? blendHex(c.slice(0, 7), WITHERED[0], clamp(k, 0, 1)) : c);

// ---------- flowers ----------
// Each kind standing on the ground at (0, 0), rows from the top: a narcissus (asphodel in winter),
// a crocus cup in its second color, a little sprig, a bud. In letters of its colors.
const SHAPES = {
  star: ['.I.', 'ICI', '.I.', '.V.'],
  cup: ['A.A', 'AAA', '.v.', '.V.'],
  sprig: ['O..', 'VO.', 'V..'],
  bud: ['A', 'V'],
  perch: ['..OO..OO.OO..', '.IOOAACAAOOI.', 'vvAAAAAAAAvvv', '..VVvVVvVV...', '....VVvVV....', '.....VVv.....'],
};
export const KINDS = ['star', 'cup', 'star', 'sprig', 'cup', 'bud'];
const cellsOf = Object.fromEntries(Object.entries(SHAPES).map(([k, rows]) => [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r - rows.length, ch]])))]));

// A flower's pixels: `grow` (0..1) of it up out of the ground, from the stem up (the bloom last),
// withered by `dry` (0..1), which also shrinks it back down as its petals go.
export function flowerPx(kind, colors, grow = 1, dry = 0) {
  const H = SHAPES[kind].length, shown = Math.ceil(H * clamp(grow, 0, 1) * (1 - 0.6 * clamp(dry, 0, 1)) - 1e-6);
  return cellsOf[kind].filter(([, r]) => r >= -shown).map(([c, r, ch]) => [c, r, wither(colors[ch] || PLAIN[ch], dry)]);
}

// A meadow: flowers on surfaces, as one prop (behind everyone, or in front with front: true).
// plant(x, y, { ledge, kind, grow, life, wilt, delay }) puts one there that grows up out of the
// ground over `grow` ms, stays in bloom `life` ms (Infinity: until wiltAll) and wilts away over
// `wilt` ms; on a surface (ledge) it stays put when the surface moves. Colors are its blooms' as
// it plants them. With `done` set, the meadow goes when its last flower has wilted; end() takes it
// away at once.
export function meadow(me, { front = false, scale = me.s } = {}) {
  const flowers = [];
  const m = { kind: 'meadow', owner: me, alpha: 1, done: false, flowers,
    plant(x, y, { ledge = null, kind = pick(KINDS), grow = 320, life = 2600, wilt = 600, delay = 0, colors = bloomOf(me), size = 1, shown = null } = {}) {
      const q = ledge?.geom(), f = { dx: q ? x - q.x1 : x, dy: q ? y - q.y : y, ledge, kind, grow, life, wilt, colors, size, shown, t0: clockNow() + delay, until: null };
      flowers.push(f);
      return f;
    },
    // Every flower starts wilting now (over ms), and the meadow goes once they're gone.
    wiltAll(ms = 600) { const now = clockNow(); for (const f of flowers) { f.until = Math.min(f.until ?? Infinity, Math.max(now, f.t0 + f.grow)); f.wilt = ms; } m.done = true; },
    end() { props.delete(m); },
    // Where a flower of it is on screen (its foot), or null when its surface is gone.
    where(f) { const q = f.ledge?.geom(); return f.ledge && !q ? null : { x: (q ? q.x1 : 0) + f.dx, y: (q ? q.y : 0) + f.dy }; },
  };
  const draw = now => {
    for (let i = flowers.length - 1; i >= 0; i--) {
      const f = flowers[i], age = now - f.t0;
      if (age < 0) continue;
      const end = f.until ?? f.t0 + f.grow + f.life, dry = (now - end) / f.wilt;
      if (dry >= 1) { flowers.splice(i, 1); continue; }
      const at = m.where(f);
      if (!at) continue;
      const px = flowerPx(f.kind, f.colors, f.shown ?? age / f.grow, Math.max(0, dry));
      blit(px, at.x - scale / 2, at.y, scale * f.size, now, RAW);
    }
    if (m.done && !flowers.length) props.delete(m);
  };
  if (front) m.drawFront = draw; else m.draw = draw;
  props.add(m);
  return m;
}

// Whether flowers may come up on a surface: not on a line of text (a web page's), where they'd
// cover the words.
export const canBloom = ledge => !ledge || (ledge.kind !== 'text' && ledge.geom()?.sit !== false);

// A ring of flowers around (x, y) on its surface, seen from the side: `n` of them spread `w` of
// its pixels either side, every other one in front of whoever stands in the middle, the ones
// further out a little later (stagger ms), each growing in over `grow` ms and `size` times as big.
// wiltAll(ms) lets them go, end() takes them away at once.
export function ring(me, x, y, { ledge = null, n = 7, w = 9, grow = 360, stagger = 260, life = Infinity, colors = bloomOf(me), size = 1 } = {}) {
  const back = meadow(me), front = meadow(me, { front: true }), q = ledge?.geom();
  for (let i = 0; i < (canBloom(ledge) ? n : 0); i++) {
    const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    if (q && (x + k * w * me.s < q.x1 + me.s || x + k * w * me.s > q.x2 - me.s)) continue;   // (not off the end of its surface)
    (i % 2 ? front : back).plant(x + k * w * me.s, y + (i % 2 ? 0.5 * me.s : 0), { ledge, kind: KINDS[(i + 1) % KINDS.length], grow, life, delay: Math.abs(k) * stagger, colors, size });
  }
  return { back, front, wiltAll(ms) { back.wiltAll(ms); front.wiltAll(ms); }, end() { back.end(); front.end(); } };
}

// Petals let loose at (x, y): `n` of them drifting off on the air (vx, vy: which way, its pixels
// per second), falling lightly. colors: its petals, or others (dry leaves).
export function petals(me, x, y, { n = 8, vx = 0, vy = -6, spread = 8, fall = 6, life = 900, colors = petalsOf(me) } = {}) {
  const s = me.s;
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y: y + rand(-1.5, 1.5) * s, vx: (vx + rand(-spread, spread)) * s, vy: (vy + rand(-spread, spread) * 0.6) * s,
      g: fall * s, life: rand(0.7, 1.2) * life, size: rand(0.45, 0.7), color: pick(colors), fade: 0.95 });
  }
}

// ---------- stems and vines ----------
// A point on the curve from a to c, bent toward b, at t.
export const curve = (a, b, c, t) => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * b.x + t * t * c.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * b.y + t * t * c.y });

// A vine along the curve a-b-c (screen points), drawn from a for `len` (0..1) of the way, `w` of
// its pixels thick, a leaf every `leaf` pixels on alternate sides and a blossom (`bloom`: 0..1
// open) where it ends; thorns along it with `thorns`; `sway` bends it into a gentle wave. In its
// blooms' colors (bloomOf), withered by `dry`. Drawn now, on the pixel grid of scale s.
export function drawVine(ctx, s, a, b, c, { len = 1, w = 2, leaf = 4, bloom = 0, thorns = false, dry = 0, colors, sway = 0 }) {
  const n = Math.max(2, Math.round(Math.hypot(c.x - a.x, c.y - a.y) / s * 1.3)), upto = Math.round(n * clamp(len, 0, 1));
  const grid = v => Math.round(v / s) * s, put = (x, y, col) => { ctx.fillStyle = wither(col, dry); ctx.fillRect(grid(x), grid(y), s, s); };
  let last = null;
  for (let i = 0; i <= upto; i++) {
    const t = i / n, p = curve(a, b, c, t), q = curve(a, b, c, Math.min(1, t + 0.01));
    const sw = Math.sin(t * 6 + sway) * sway * 0.3 * s * t;
    const x = p.x + sw, y = p.y, dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
    for (let k = 0; k < w; k++) put(x + nx * (k - (w - 1) / 2) * s, y + ny * (k - (w - 1) / 2) * s, k === w - 1 && w > 1 ? colors.v : colors.V);
    if (leaf && i > 1 && i % leaf === 0) {
      const side = (i / leaf) % 2 ? 1 : -1, lx = x + nx * side * (w / 2 + 0.5) * s, ly = y + ny * side * (w / 2 + 0.5) * s;
      put(lx, ly, colors.V); put(lx + nx * side * s, ly + ny * side * s, colors.V); put(lx + nx * side * s + dx / d * s, ly + ny * side * s + dy / d * s, colors.v);
    }
    if (thorns && i > 1 && i % 3 === 1) {
      const side = i % 2 ? 1 : -1;
      put(x + nx * side * (w / 2 + 0.5) * s, y + ny * side * (w / 2 + 0.5) * s, colors.K);
    }
    last = { x, y, dx: dx / d, dy: dy / d };
  }
  if (bloom > 0 && last) {                                   // the blossom where it ends (a bud while it opens)
    const head = bloom < 0.5 ? [[0, 0, 'C']] : cellsOf.star.filter(([, r]) => r < -1).map(([cc, r, ch]) => [cc, r + 3, ch]);
    for (const [cc, r, ch] of head) put(last.x + cc * s, last.y + r * s, colors[ch]);
  }
  return last;
}

// A briar `h` of its pixels tall standing on (x, y), leaning out by `lean` (-1..1): a stem with
// thorns on alternate sides and a sharp pale tip, in its vine's and thorns' colors.
export function thornPx(h, colors, lean = 0) {
  const px = [];
  for (let r = 0; r < h; r++) {
    const off = Math.round(lean * r * 0.6), side = lean >= 0 ? 1 : -1;
    px.push([off, -1 - r, r >= h - 2 ? colors.K : colors.v]);
    if (r < 2) px.push([off - side, -1 - r, colors.V]);                              // a thicker foot
    if (r > 1 && r < h - 2 && r % 3 === 2) px.push([off + (r % 6 === 2 ? side : -side), -1 - r, colors.K]);   // its thorns
  }
  return px;
}
export const blitRaw = (px, x, y, s, now) => blit(px, x, y, s, now, RAW);
