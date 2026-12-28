// Zeus breaks the sky, his last resort when he's losing a fight (fights.js calls ultra). The sky is
// his, and it's solid: he hurls his thunderbolt straight up, and it sticks in it like an axe in ice.
// From there cracks run along the sky in jerks to above each of his foes, and down through them to
// the ground. Then nothing happens. He turns away from it, closes his eyes and strokes his beard,
// and behind him the sky breaks open from top to bottom, each rift in the shape of a huge
// thunderbolt, and there is Olympus: golden temples on banks of cloud, a rainbow, a sun with turning
// rays: one heaven, however many rifts it's seen through. Whoever stood there is struck, shards of
// sky rain down. The rifts close from the ground up in dust of every color, and his thunderbolt drops
// back into his hand, held up without looking.
//
// ultra(g, targets, strike): targets are the companions it's aimed at (its opponent, or everyone
// else on screen); strike(target) is called as the sky breaks behind each (fights.js does the rest).
// It needs block arms and a thunderbolt it carries (weapons.js); heaven has the colors of its
// outfit's lightning (lightning.js).
//
// All of it lies on a grid of cells over the whole screen, `u` screen pixels each (two of its own
// pixels, more on a tall screen). The cracks and what's behind the sky are kept as small pictures,
// and the rifts are holes through which the second one shows: they cost four shapes a frame.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, chance, hash, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { blit, linePx } from '../pixels.js';
import { blendHex, mixHex, hexToRgb } from '../color.js';
import * as fx from '../particles.js';
import { EMPTY, weaponOf, itemPx, reachOf, holdAt, carryAngle, fist, drawTurned } from './weapons.js';
import { lightningOf, drawLightning, jagged, crackle, flash, zap, scorch } from './lightning.js';
import { boltTip } from './thunderbolt.js';
import { slam } from './warleap.js';
import { before, flies, middleOf, clash } from './godsclash.js';

const BACK = [0.34, 0.66], ZIG = 0.42;  // how far down it a rift jumps back, twice, and how far (of its width): a thunderbolt's zigzag
const EDGE = 2;                         // how thick the sky is where it's broken, in cells
const RAISED = 2.9, LOW = 0.45;         // its arm raised, and swung low for the throw (radians out from hanging)
const STROKE = [-1.05, -1.45];          // its hand at its beard, and drawn down it (cloudthrone.js)

// A small picture, a pixel a cell, drawn scaled up over the screen (`high` rows of it, from row `from`).
function keptPicture(cols, rows) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = cols; canvas.height = rows;
  const image = ctx.createImageData(cols, rows);
  let changed = false;
  return {
    set(c, r, [red, green, blue, alpha = 255]) { const i = (r * cols + c) * 4; image.data[i] = red; image.data[i + 1] = green; image.data[i + 2] = blue; image.data[i + 3] = alpha; changed = true; },
    draw(u, from = 0, high = rows) {
      if (changed) { ctx.putImageData(image, 0, 0); changed = false; }
      env.ctx.save();
      env.ctx.imageSmoothingEnabled = false;
      env.ctx.drawImage(canvas, 0, from, cols, high, 0, 0, cols * u, high * u);
      env.ctx.restore();
    },
  };
}

// ---------- behind the sky ----------
const RAINBOW = ['#FF6B6B', '#FFA94D', '#FFE45C', '#63D87A', '#58B4FF', '#A57BFF'];
const TURNS = 4, RAYS = 11, SINK = 5;   // pictures between which the rays turn, how many rays, and how many cells heaven sinks as it opens
const FAR = [0.05, 0.12, 0.2, 0.31, 0.4, 0.52, 0.72];   // where each color of its sky ends, out from the sun (of the width it's laid out for)
// Its temples by size: half as wide as the front, a column's width, from one column to the next.
const TEMPLES = [[4, 1, 2], [6, 1, 3], [8, 2, 5], [13, 3, 6], [16, 3, 6], [19, 3, 6], [22, 3, 6]];

// The color of a temple at (dx, up) from the middle of its lowest step, or null beside it.
function templeAt([half, col, pitch], dx, up, { light, shade, gold, dark }) {
  const large = half > 7, out = Math.abs(dx), steps = large ? 2 : 1, tall = Math.round(half * 0.95), roof = Math.ceil(half * 0.55);
  if (up < 0) return null;
  if (up < steps) return out <= half + steps - up ? (up === steps - 1 ? light : shade) : null;
  if ((up -= steps) < tall) { const m = (dx + half) % pitch; return out > half ? null : m >= col ? dark : large && m === col - 1 ? shade : light; }
  if ((up -= tall) < steps) return out <= half + 1 ? gold : null;
  const w = (half + 2) * (1 - (up - steps) / roof);
  return up - steps < roof && out <= w ? (out > w - 2 ? gold : light) : null;
}

// The heaven behind these rifts, `cols` by `rows` cells: laid out in the rift if there's one; with several it's one
// sky across the screen, its temple in the rift nearest their middle, and each shows the piece that lies behind it.
// paint(n) paints its next n rows (all at once would hold up a frame).
function heavenBehind(me, rifts, cols, rows) {
  const [white, pale, main, glow, deep] = lightningOf(me), high = rows + SINK, rgb = list => list.map(hexToRgb), bows = rgb(RAINBOW).reverse();
  const SKY = rgb([white, pale, blendHex(pale, main, 0.55), main, blendHex(main, white, 0.6), blendHex(glow, white, 0.45), glow, blendHex(glow, deep, 0.5)]);
  const stone = { light: hexToRgb(blendHex(white, pale, 0.35)), shade: hexToRgb(mixHex(pale, 0.8)), gold: hexToRgb(main), dark: hexToRgb(mixHex(main, 0.5)) };
  // Banks of cloud one in front of the other, each [its lit top, itself, its shade], bluer the nearer.
  const BANKS = Array.from({ length: 5 }, (_, i) => rgb([white, blendHex(white, glow, 0.1 + 0.13 * i), blendHex(blendHex(white, glow, 0.35 + 0.13 * i), deep, 0.06 * i)]));
  const [first] = rifts, many = rifts.length > 1, ground = Math.round(rows * (first.high && !many ? 0.8 : 0.45)), wide = many ? rows * 0.9 : first.wide;
  const xs = rifts.map(q => q.middleAt(ground)), mean = xs.reduce((sum, v) => sum + v, 0) / xs.length, x = Math.round(xs.reduce((a, b) => (Math.abs(b - mean) < Math.abs(a - mean) ? b : a)));
  const fits = n => TEMPLES.findLast(([half]) => half <= n) ?? TEMPLES[0], large = fits(many ? rows * 0.17 : first.widthAt(ground / first.end) * 0.27), [half] = large, small = fits(half * 0.55), aside = Math.round(half * 1.75 + small[0]);
  const temples = [{ x, up: 0, size: large }, { x: x - aside, up: -1, size: small }, { x: x + aside, up: -1, size: small }];
  const base = ground + SINK, sun = base - half, puff = clamp(wide * 0.2, 5, 16), step = Math.max(4, (rows - ground) / 5);
  // The rainbow, how thick each color is, its inner radius and its middle's row: over the temple, or from the first rift to the last, high up between them.
  const bow = many ? Math.max(2, Math.round(rows * 0.03)) : half > 7 ? 2 : 1, rise = ground - rows * 0.05, span = Math.max(half * 3, ...xs.map(v => Math.abs(v - x))), round = (span * span + rise * rise) / (2 * rise);
  const arch = many ? round - RAINBOW.length * bow : Math.round(half * 1.6 + 3), middle = many ? base - rise + round : base;
  // How high bank i is in column c: large puffs side by side and small ones between them, each a height of its own.
  const bankTop = (i, c) => base + (i ? 2 + (i - 0.6) * step : 3) - Math.max(...[1, 0.55].map((size, j) => {
    const p = puff * (1 + 0.15 * i) * size, k = (c - x) / p + i * 0.37 + j * 0.3, n = Math.floor(k), off = 2 * (k - n) - 1;
    return Math.sqrt(1 - off * off) * p * (0.35 + 0.35 * hash(n, i + 9 * j, first.seed));
  }));
  const cloudAt = (c, r, i) => { const deepIn = r - bankTop(i, c); return deepIn < 0 ? null : BANKS[i][deepIn < 2.2 ? 0 : deepIn < step * 0.7 ? 1 : 2]; };
  function still(c, r) {                             // what doesn't turn with the rays, from the front to the back
    for (let i = BANKS.length - 1; i > 0; i--) { const cloud = cloudAt(c, r, i); if (cloud) return cloud; }
    for (const temple of temples) { const color = templeAt(temple.size, c - temple.x, base - temple.up - r, stone); if (color) return color; }
    return cloudAt(c, r, 0);
  }
  const picture = keptPicture(cols, high * TURNS);
  let row = 0;
  return {
    paint(n) {
      for (const end = Math.min(high, row + n); row < end; row++) {
        // (Where it can be seen, from before it sinks until it has, and with room for one that backs off meanwhile.)
        const near = rifts.map(q => { const from = q.middleAt(row - SINK), to = q.middleAt(row), reach = q.widthAt(clamp((row - SINK) / q.end, 0, 1)) * 0.75 + 16; return [Math.min(from, to) - reach, Math.max(from, to) + reach]; });
        for (let c = 0; c < cols; c++) {
          if (!near.some(([from, to]) => c > from && c < to)) continue;   // (nobody sees it there)
          const fixed = still(c, row);
          if (fixed) { for (let k = 0; k < TURNS; k++) picture.set(c, row + k * high, fixed); continue; }
          const dx = c - x, dy = row - sun, far = Math.hypot(dx, dy) / wide + (hash(c, row, 5) - 0.5) * 0.025, ring = FAR.findIndex(v => far < v), i = ring < 0 ? FAR.length : ring;
          const turn = Math.atan2(dy, dx) / (2 * Math.PI) * RAYS + RAYS, stripe = me.evil ? null : bows[Math.floor((Math.hypot(dx, row - middle) - arch) / bow)];
          for (let k = 0; k < TURNS; k++) {
            const color = SKY[i > 1 && (turn + k / TURNS) % 1 < 0.5 ? i - 1 : i];
            picture.set(c, row + k * high, stripe ? stripe.map((v, j) => lerp(color[j], v, 0.8)) : color);
          }
        }
      }
    },
    // Over the screen, `sunk` (0..1) of the way down, only where it's clipped to.
    draw(now, u, sunk) {
      this.paint(high);
      picture.draw(u, (Math.floor(now / 150) % TURNS) * high + SINK - Math.round(SINK * sunk), rows);
    },
  };
}

// ---------- a rift ----------
// A jagged crack from cell a to cell b.
function crackTo(a, b, jag) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)), cells = [];
  for (let i = 1, from = a; i <= n; i++) {
    const to = i === n ? b : [Math.round(lerp(a[0], b[0], i / n)), Math.round(lerp(a[1], b[1], i / n) + rand(-jag, jag))];
    cells.push(...linePx(from[0], from[1], to[0], to[1], '').slice(i > 1 ? 1 : 0));
    from = to;
  }
  return cells;
}

// The rift that opens behind `foe`, one of `n`: from the top of the screen down to its feet, or, if
// it stands high up, on to the bottom, wide at the top and narrow below. dir: the side of its maker
// the foe is on. aim() lays it through where the foe is now; cut(now) works out its edges as far
// as it's `open` (0..1) and `shut` again (0..1), rows 0 to `to`.
function riftBehind(foe, dir, n, u) {
  const cols = env.W / u, rows = Math.ceil(env.H / u), high = foe.y < env.H * 0.6;
  const wide = Math.max(7, Math.min(0.36 * env.W, 0.62 * env.H, 0.72 * env.W / n) / u), foot = high ? wide * 0.6 : clamp(wide * 0.3, Math.min(wide, (foe.shape.bw + 6) * foe.s / u), wide);
  const top = clamp(foe.x / u - dir * wide * 0.5, Math.min(cols, wide) / 2, cols - Math.min(cols, wide) / 2);
  const rift = { foe, high, wide, seed: Math.floor(rand(0, 1000)), end: rows, it: 1, off: 0, path: null, down: null, broken: 0, open: 0, shut: 0, c: [], w: [], l: [], r: [], to: 0,
    widthAt: t => lerp(foot, wide, (1 - t) ** 1.1),
    middleAt: r => lerp(top, foe.x / u, clamp(r / rift.end, 0, 1)) + rift.off * clamp(r / rift.it, 0, 1),   // (in row r, without its zigzag)
    aim() {
      const feet = foe.y / u, end = rift.end = high || feet > rows - 4 ? rows : Math.ceil(feet) + 5, [a, b] = BACK;
      Object.assign(rift, { c: [], w: [], off: 0 });
      for (let r = 0; r < end; r++) {
        const t = r / end, w = rift.widthAt(t), k = t < a ? t / a - 0.5 : t < b ? (t - a) / (b - a) - 0.5 : ((t - b) / (1 - b) - 1) / 2;
        rift.c.push(rift.middleAt(r) + dir * ZIG * w * k);
        rift.w.push(w * (end < rows ? clamp((end - r) / (end - feet), 0, 1) : 1));   // (it ends in a point where there's screen below it)
      }
      const it = rift.it = clamp(Math.round(feet) - 3, 1, end - 1), off = foe.x / u - rift.c[it];
      rift.c = rift.c.map((c, r) => c + off * Math.min(1, r / it));
      rift.off = off;
    },
    cut(now, open = rift.open) {
      const { c, w, l, r, seed } = rift, tick = Math.floor(now / 90), zip = (c.length + 9) * (1 - rift.shut);
      for (rift.to = 0; rift.to < c.length; rift.to++) {
        const row = rift.to - rift.to % 2, half = w[row] * open * clamp((zip - row) / 9, 0, 1) / 2, rough = Math.min(1, half / 3);   // (broken off two rows at a time)
        const torn = k => rough * (hash(row >> 2, seed, k) * 3 - 1.5 + (hash(row >> 2, tick, seed + k) < 0.1 ? 1 : 0));
        l[rift.to] = Math.round(c[row] - half - torn(1)); r[rift.to] = Math.round(c[row] + half + torn(2));
        if (r[rift.to] <= l[rift.to]) break;
      }
    },
    // The cells of the crack it opens from, with splinters off it, in the order they break: from row `from`, where the other one comes in, up and down.
    crackFrom(from) {
      const { c, seed } = rift, cells = [], at = r => Math.round(c[r] + (hash(r >> 2, seed, 3) * 2 - 1) * Math.max(1.2, wide * 0.025));
      for (let r = 0; r < c.length; r++) {
        for (let k = at(Math.max(0, r - 1)); k !== at(r); k += Math.sign(at(r) - k)) cells.push([k, r]);
        cells.push([at(r), r]);
      }
      for (let k = 0; k < 6; k++) {
        const r = Math.round(c.length * (0.06 + 0.15 * k)), n = (k % 2 ? 1 : -1) * wide * (0.06 + 0.1 * hash(k, seed, 7));
        cells.push(...linePx(at(r), r, Math.round(at(r) + n), Math.round(r + Math.abs(n) * 0.7), ''));
      }
      const far = ([, r]) => (r < from ? (from - r) / from : (r - from) / (c.length - from));
      return cells.sort((a, b) => far(a) - far(b));
    },
  };
  rift.aim();
  return rift;
}

// ---------- the sky ----------
// Shards of it: lit along one edge, dark along the other, in four turns each.
const SHARDS = [['.LL..', 'LGGG.', 'LGGGD', '.GGD.', '..D..'], ['LLL.', 'LGGD', '.GGD', '..GD', '...D'], ['..L', '.LG', 'LGD', 'GD.', 'D..'], ['.L', 'LG', 'GD', 'D.']];

// The sky over everyone, a prop: how dark it is (dim), the thunderbolt in it (bolt), its cracks, its rifts, and the
// shards that fall out of it. at: the cell the bolt hits. A crack is { cells, n: how many of them it has got through }.
function skyOver(me, foes, dir, at, u) {
  const s = me.s, colors = lightningOf(me), [white, pale, main, glow, deep] = colors, soft = blendHex(main, white, 0.35), night = blendHex('#0A0D1C', deep, 0.18), broken = blendHex(deep, '#0A0D1C', 0.55), weapon = itemPx(me, weaponOf(me));
  const rifts = foes.map(foe => riftBehind(foe, Math.sign(foe.x - me.x) || dir, foes.length, u)), quarter = px => px.map(([c, r, color]) => [-r, c, color]);
  const turned = SHARDS.map(art => {
    const px = art.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, { L: white, G: glow, D: deep }[ch]]]))), half = quarter(quarter(px));
    return [px, quarter(px), half, quarter(half)];
  });
  // The web of cracks around the bolt: seven out from it, and short ones from each to the next.
  const arms = Array.from({ length: 7 }, (_, k) => { const a = (k + rand(-0.3, 0.3)) / 7 * 2 * Math.PI, n = env.H / u * rand(0.09, 0.19); return crackTo(at, [Math.round(at[0] + Math.cos(a) * n), Math.round(at[1] + Math.sin(a) * n * 0.8)], 1.4); });
  const web = arms.map(cells => ({ cells, n: 0, from: 0 }));
  arms.forEach((cells, k) => { const from = k % 2 ? 0.45 : 0.75, [a, b] = [cells, arms[(k + 1) % 7]].map(q => q[Math.floor(q.length * from)]); web.push({ cells: linePx(a[0], a[1], b[0], b[1], ''), n: 0, from }); });
  // The picture of all cracks: the light that comes through them, the broken edge beside them, and a white-hot line, each over the one before.
  const cols = Math.ceil(env.W / u), rows = Math.ceil(env.H / u), cracks = keptPicture(cols, rows), kinds = new Uint8Array(cols * rows), LIGHT = [[soft, 0.5], [broken, 0.92], [white, 1]].map(([color, alpha]) => [...hexToRgb(color), alpha * 255]);
  const mark = (c, r, kind) => { if (c >= 0 && c < cols && r >= 0 && r < rows && kinds[r * cols + c] < kind) { kinds[r * cols + c] = kind; cracks.set(c, r, LIGHT[kind - 1]); } };
  let arcs = [], nextArcs = 0;

  // These rifts as one path, `out` cells wider all round; `left` and `right`: narrower there.
  function outline(list, out, left = 0, right = 0) {
    env.ctx.beginPath();
    for (const { l, r, to } of list) for (let i = 0, from = 0; i < to; i++) {
      if (i + 1 < to && l[i + 1] === l[i] && r[i + 1] === r[i]) continue;   // (rows alike are one rectangle)
      const w = r[i] - l[i] + 2 * out - left - right;
      if (w > 0) env.ctx.rect((l[i] - out + left) * u, (from - out) * u, w * u, (i + 1 - from + 2 * out) * u);
      from = i + 1;
    }
  }
  const sky = { kind: 'sky', owner: me, alpha: 1, u, at, rifts, dim: 0, heal: 0, sunk: 0, lit: 0, heaven: null, bolt: null, shards: [],
    draw(now) {
      const ctx = env.ctx, a = ctx.globalAlpha, open = rifts.filter(q => q.open > 0);
      const fill = (color, alpha) => { ctx.globalAlpha = a * alpha; ctx.fillStyle = color; ctx.fill(); };
      if (sky.dim > 0) { ctx.globalAlpha = a * 0.32 * sky.dim; ctx.fillStyle = night; ctx.fillRect(0, 0, env.W, env.H); }
      if (sky.lit > 0) { ctx.globalAlpha = a * 0.12 * sky.lit; ctx.fillStyle = white; ctx.fillRect(0, 0, env.W, env.H); }
      if (web[0].n && sky.heal < 1) { ctx.globalAlpha = a * (1 - sky.heal) * (0.92 + 0.08 * Math.sin(now / 90)); cracks.draw(u); }
      for (const q of open) q.cut(now);
      const holes = open.filter(q => q.to > 0);
      if (holes.length) {
        outline(holes, 3); fill(soft, 0.6);
        outline(holes, 1); fill(white, 1);
        outline(holes, 0); fill(broken, 1);
        ctx.globalAlpha = a;
        ctx.save();
        outline(holes, 0, EDGE, 1); ctx.clip();
        sky.heaven?.draw(now, u, sky.sunk);
        ctx.restore();
        if (now > nextArcs) {                          // lightning leaping off its edges
          nextArcs = now + 80;
          arcs = Array.from({ length: 3 }, () => { const q = pick(holes), i = Math.floor(rand(0, q.to)), side = pick([-1, 1]), x = (side < 0 ? q.l[i] : q.r[i]) * u, y = i * u; return jagged({ x, y }, { x: x + side * rand(7, 16) * s, y: y + rand(-9, 9) * s }, s, 2, 3); });
        }
        drawLightning(arcs, s, colors, 0.9, now);
      }
      ctx.globalAlpha = a;
      sky.shards = sky.shards.filter(q => {
        const t = (now - q.born) / 1000, x = q.x + q.vx * t, y = q.y + q.vy * t + 100 * s * t * t;
        if (y >= floorY()) { zap(me, x, floorY() - s, 3, 9, colors); return false; }
        blit(q.px[Math.floor(t * q.spin) % 4], x, y, q.size, now, null);
        return true;
      });
    },
    drawFront(now) {
      const ctx = env.ctx, a = ctx.globalAlpha;
      // The light that comes out as it breaks, over whoever stands there.
      for (const q of rifts) { const k = q.broken ? 1 - (now - q.broken) / 420 : 0; if (k > 0 && q.to > 0) { outline([q], 1); ctx.globalAlpha = a * 0.7 * k * k; ctx.fillStyle = white; ctx.fill(); } }
      ctx.globalAlpha = a;
      if (sky.bolt) drawTurned(weapon, sky.bolt.x, sky.bolt.y, Math.round(sky.bolt.s), sky.bolt.angle, me.look, now);
    },
    // A crack runs on, to t (0..1) of its length; and the web around the bolt.
    run(crack, t) {
      for (const to = Math.round(crack.cells.length * t); crack.n < to; crack.n++) {
        const [c, r] = crack.cells[crack.n];
        for (let k = 0; k < 9; k++) mark(c + k % 3 - 1, r + Math.floor(k / 3) - 1, 1);
        mark(c + 1, r, 2); mark(c, r, 3);
      }
    },
    spread(t) { for (const crack of web) sky.run(crack, clamp((t - crack.from) / (1 - crack.from), 0, 1)); },
    // Pieces of it break off along a rift's edges.
    shatter(q, n) {
      q.cut(clockNow(), 1);
      for (let k = 0; k < n; k++) {
        const i = Math.floor(rand(0.03, 0.75) * q.to), side = k % 2 ? 1 : -1;
        sky.shards.push({ x: (side < 0 ? q.l[i] : q.r[i]) * u, y: i * u, vx: side * rand(4, 34) * s, vy: -rand(0, 26) * s, born: clockNow(), spin: rand(5, 11), size: k % 4 < 2 ? u : s, px: pick(turned) });
      }
    },
    // Crumbs of it off the end of each crack.
    crumble() {
      for (const q of rifts) {
        const [c, r] = q.path.cells[q.path.n - 1] ?? at;
        if (chance(0.5)) fx.emit({ kind: 'square', x: c * u, y: r * u, vx: rand(-5, 5) * s, vy: rand(0, 6) * s, g: 70 * s, life: rand(400, 700), size: rand(0.5, 1), color: pick([white, glow, main]), fade: 1 });
      }
    },
    // Dust of it where the rifts close, gold and of every color.
    dust() {
      for (const q of rifts) for (let k = 0; k < 5; k++) if (q.to > 0 && chance(1 / Math.sqrt(rifts.length))) {
        const x = (q.c[q.to - 1] + rand(-4, 4)) * u, y = q.to * u;
        if (k) fx.emit({ kind: 'square', x, y, vx: rand(-9, 9) * s, vy: rand(1, 7) * s, g: 7 * s, life: rand(1400, 2500), size: rand(0.3, 0.8) * u / s, color: pick(me.evil ? colors : [...RAINBOW, main, main, main, pale]), fade: 1 });
        else if (chance(0.4)) fx.star(x, y, 700, { color: main, core: white, unit: s });
      }
    },
  };
  props.add(sky);
  return sky;
}

// ---------- another god's attack in the way (godsclash.js) ----------
const GREAT = 3;                        // how large the thunderbolt is then, its pixels
// A crack in the air by itself, a prop: `cells` of it, of which `n` are open, but for the first ones where it is `shut` again (0..1). Light in it, and a broken edge.
function crackProp(me, cells, u) {
  const [white, , main, , deep] = lightningOf(me), soft = blendHex(main, white, 0.35), broken = blendHex(deep, '#0A0D1C', 0.55);
  const prop = { kind: 'crack', owner: me, alpha: 1, cells, n: 0, shut: 0, draw(now) {
    const { ctx } = env, a = ctx.globalAlpha, open = cells.slice(Math.floor(cells.length * prop.shut), Math.max(0, Math.round(prop.n)));
    const all = (color, alpha, x, y, w) => { ctx.globalAlpha = a * alpha; ctx.fillStyle = color; for (const [c, r] of open) ctx.fillRect((c + x) * u, (r + y) * u, w * u, w * u); };
    all(broken, 0.95, -1, -1, 3); all(soft, 1, -0.5, -0.5, 2); all(white, 0.9 + 0.1 * Math.sin(now / 60), 0, 0, 1);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}
// His thunderbolt gone cold, a prop: knocked out of the sky at (x, y) it flies over in a high arc, turning, and drops beside him, where it lies.
const COLD = ['#D5D9E2', '#A3A9B8', '#737A8C', '#4E5465'], DROPS = 780;
function coldBolt(me, x, y, dir) {
  const s = me.s, tags = [], px = itemPx(me, weaponOf(me)).map(([c, r, tag]) => { if (!tags.includes(tag)) tags.push(tag); return [c, r + 3, COLD[Math.min(3, tags.indexOf(tag))]]; }), t0 = clockNow(), side = me.shape.bw / 2 + 5;
  let there = false;
  const prop = { kind: 'coldBolt', owner: me, alpha: 1, draw(now) {
    const t = Math.min(1, (now - t0) / DROPS), to = { x: clamp(me.x + dir * side * s, 5 * s, env.W - 5 * s), y: me.y - 1.5 * s }, high = Math.min(y - 8 * s, 0.24 * env.H);
    if (there) { drawTurned(px, there.x, there.y, there.s, there.angle, null, now); return; }
    const at = { x: lerp(x, to.x, t), y: lerp(y, to.y, t * t) - 4 * high * t * (1 - t), s: Math.round(lerp(GREAT * s, 1.5 * s, t)), angle: dir * (-3 * Math.PI * t + 1.1 * t) };
    drawTurned(px, at.x, at.y, at.s, at.angle, null, now);
    if (t === 1) { there = at; fx.burst(at.x, me.y, s, ['#EDE7DF', '#D8CFC2'], 8, 7, 10, 300); }
  } };
  return prop;
}

// Along a crack in jerks: `n` of them, a rest after each.
const jerks = (t, n) => (Math.floor(t * n) + easeOut(Math.min(1, (t * n % 1) * 2.4))) / n;
// A rift breaking open, `ms` after it began: at once, a little too wide, and back.
const breaking = ms => (ms < 0 ? 0 : ms < 140 ? 0.05 + 1.09 * easeOut(ms / 140) : 1 + 0.14 * (1 - easeOut(Math.min(1, (ms - 140) / 240))));

// All of it. `hold`: the first one of these foes is another god, whose own big attack goes through this one before it lands (godsclash.js). The
// thunderbolt doesn't stay in the sky then: the crack runs on behind it, down at that one.
async function skybreak(g, targets, strike, hold = null) {
  const me = g.me, s = me.s, p = me.pose, weapon = weaponOf(me), a0 = carryAngle(me), colors = lightningOf(me), foes = targets.filter(Boolean), n = foes.length;
  const dir = (n && Math.sign(foes[0].x - me.x)) || me.face || 1, u = Math.ceil(Math.max(2 * s, env.H / 135)), head = me.bbox ? me.bbox.t : me.y - 24 * s;
  const hit = { x: clamp(me.x + dir * 4 * s, 8 * s, Math.max(8 * s, env.W - 8 * s)), y: clamp(head - 14 * s, 3 * u, Math.max(3 * u, env.H * 0.15)) };
  const sky = skyOver(me, foes, dir, [Math.round(hit.x / u), Math.round(hit.y / u)], u), { rifts } = sky;
  let charge = null;
  try {
    // Its thunderbolt raised, crackling brighter and brighter, and it gets dark.
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    Object.assign(p, { grip: weapon, eyes: 'up' });
    await animate(340, g, t => holdAt(me, lerp(0, RAISED, easeOut(t)), lerp(a0, 0, easeOut(t))));
    charge = crackle(me, () => boltTip(me, 0.5), { r: 6, every: 60, colors, sparks: 0.7 });
    await animate(760, g, t => {
      sky.dim = 0.6 * easeInOut(t);
      me.tint = c => (c[0] === '#' ? blendHex(c.slice(0, 7), colors[1], 0.35 * t) : c);
      me.rot = Math.sin(t * 60) * 0.02 * t;
    });
    // Down it swings, low, and hurls it straight up.
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    await animate(300, g, t => { const k = easeInOut(t); holdAt(me, lerp(RAISED, LOW, k), lerp(0, 0.5, k)); me.rot = dir * 0.07 * k; });
    charge.stop(); charge = null;
    setShape(me, 'side', 'side', dir);
    pulse(me, 'stretch');
    await animate(110, g, t => { holdAt(me, lerp(LOW, RAISED, t), lerp(0.5, 0, t)); me.rot = dir * lerp(0.07, -0.05, t); me.jump = 3 * s * t; });
    const from = fist(me), size = Math.min(2 * s, u), stuck = hit.y + reachOf(itemPx(me, weapon)) * size * 0.7;
    p.grip = EMPTY; me.tint = null;
    sky.bolt = { ...from, s, angle: 0 };
    zap(me, from.x, from.y, 10, 16, colors);
    await animate(400, g, t => {
      Object.assign(sky.bolt, { x: lerp(from.x, hit.x, t), y: lerp(from.y, stuck, t), s: lerp(s, size, t), angle: (1 - t) * dir * -4 * Math.PI });
      me.jump = 3 * s * (1 - t); me.rot = -dir * 0.05 * (1 - t);
      for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: sky.bolt.x + rand(-2, 2) * s, y: sky.bolt.y + rand(0, 8) * s, vx: rand(-4, 4) * s, vy: rand(4, 14) * s, life: rand(220, 400), size: rand(0.5, 0.9), color: pick(colors.slice(0, 4)), shrink: true, fade: 1 });
    });
    // It sticks in the sky, and the sky cracks around it.
    flash(me, hit.x, hit.y, 9, 260, colors);
    zap(me, hit.x, hit.y, 14, 22, colors);
    await animate(440, g, t => { sky.spread(jerks(t, 2)); sky.bolt.x = hit.x + Math.sin(t * 50) * (1 - t) * 0.8 * s; holdAt(me, lerp(RAISED, 0, easeInOut(t)), a0); });
    if (hold) return await runsAt(g, sky, foes[0], hold);
    // The cracks run on, in jerks, to above each of its foes...
    for (const q of rifts) { q.aim(); q.path = { cells: crackTo(sky.at, [Math.round(q.c[sky.at[1]] ?? sky.at[0]), sky.at[1]], 3), n: 0 }; }
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(1500, g, t => { for (const q of rifts) sky.run(q.path, jerks(t, 5)); sky.crumble(); });
    // ...and down through them.
    const later = Math.min(70, 400 / Math.max(1, n));
    for (const q of rifts) { q.aim(); q.down = { cells: q.crackFrom(sky.at[1]), n: 0 }; }
    await animate(240 + later * n, g, t => rifts.forEach((q, i) => sky.run(q.down, clamp((t * (240 + later * n) - later * i) / 240, 0, 1))));
    for (const { foe } of rifts) zap(me, foe.x, foe.y - s, 5, 12, colors);
    // Nothing. It turns away from it, closes its eyes and strokes its beard, while heaven gets ready.
    sky.heaven = n ? heavenBehind(me, rifts, Math.ceil(env.W / u), Math.ceil(env.H / u)) : null;
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: 'closed', wrist: 0, armR: 'side' });
    const stroke = ms => { p.armR = lerp(STROKE[0], STROKE[1], 0.5 - 0.5 * Math.cos(ms / 330)); };
    await animate(860, g, t => { sky.dim = lerp(0.6, 1, t); sky.heaven?.paint(4); if (t > 0.35) stroke((t - 0.35) * 860); else p.armR = lerp(0, STROKE[0], t / 0.35); });
    // And the sky breaks open.
    const each = n > 1 ? Math.min(150, 800 / n) : 0, all = each * Math.max(0, n - 1) + 1800;
    await animate(all, g, t => {
      const now = clockNow(), ms = t * all;
      sky.sunk = easeOut(Math.min(1, ms / 1100)); sky.lit = Math.max(0, 1 - ms / 800);
      rifts.forEach((q, i) => {
        if (ms >= each * i && !q.broken) {
          const { foe } = q, y = foe.y - (foe.shape.bh + foe.shape.leg) * foe.s / 2;
          q.aim(); q.broken = now;
          sky.shatter(q, Math.max(5, Math.round(28 / n)));
          slam(me, foe.x, foe.y, n > 2 ? 1.1 : 1.7); scorch(me, foe.x, foe.y, { wide: 6, life: 2600 });
          fx.burst(foe.x, y, s, colors.slice(0, 4), 22, 26, 10, 640);
          strike(foe);
        }
        q.open = q.broken ? breaking(ms - each * i) : 0;
        if (q.open && chance(0.16)) { const r = Math.floor(rand(0.05, 0.9) * q.to); fx.star(lerp(q.l[r], q.r[r], rand(0.2, 0.8)) * u, r * u, 520, { color: colors[2], core: colors[0], unit: s }); }
      });
      stroke(560 + ms);
    });
    // The rifts close from the ground up. It holds up its hand, without looking...
    const arm = p.armR;
    await animate(560, g, t => { for (const q of rifts) q.shut = t * t; sky.dust(); sky.dim = lerp(1, 0.4, t); p.armR = lerp(arm, Math.PI, easeInOut(clamp(t * 1.8 - 0.8, 0, 1))); });
    for (const q of rifts) q.open = 0;
    // ...and the thunderbolt drops into it.
    const high = { ...sky.bolt };
    await animate(360, g, t => { const to = fist(me); Object.assign(sky.bolt, { x: lerp(high.x, to.x, t), y: lerp(high.y, to.y, t * t), s: lerp(high.s, s, t) }); sky.heal = t; sky.dim = 0.4 * (1 - t); });
    sky.bolt = null; p.grip = null;
    flash(me, fist(me).x, fist(me).y - 2 * s, 6, 220, colors);
    zap(me, fist(me).x, fist(me).y - 2 * s, 12, 15, colors);
    pulse(me, 'squash');
    await wait(320, g);
    p.eyes = 'center';
    await animate(240, g, t => { p.armR = Math.PI * (1 - easeInOut(t)); });
  } finally {
    charge?.stop();
    props.delete(sky);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    Object.assign(me, { tint: null, rot: 0, jump: 0 });
  }
  setShape(me, 'normal', 'front');
  pulse(me, 'stretch');
  await wait(200, g);
}

// From where it sticks in the sky the thunderbolt runs on, the crack behind it: along the sky, and down at the one before whom it is held.
async function runsAt(g, sky, spot, hold) {
  const me = g.me, s = me.s, p = me.pose, { u, at } = sky, colors = lightningOf(me), size = GREAT * s, reach = reachOf(itemPx(me, weaponOf(me))) * size, dir = Math.sign(spot.x - me.x) || 1;
  const above = [Math.round(lerp(spot.x / u, at[0], 0.3)), at[1]], from = { ...sky.bolt }, down = Math.atan2(spot.x - above[0] * u, -(spot.y - above[1] * u)), way = [Math.sin(down), -Math.cos(down)];
  const ends = [Math.round((spot.x - way[0] * reach) / u), Math.round((spot.y - way[1] * reach) / u)], along = crackTo(at, above, 3), drop = crackTo(above, ends, 2).slice(1), crack = { cells: along.concat(drop), n: 0 };
  // The bolt at the end of what is open, turning into the way it goes.
  const leads = (part, turn) => {
    sky.run(crack, part);
    const [c, r] = crack.cells[Math.max(0, crack.n - 1)];
    Object.assign(sky.bolt, { x: (c + 0.5) * u, y: (r + 0.5) * u, s: size, angle: lerp(from.angle, turn, clamp(part * 5, 0, 1)) });
    if (chance(0.6)) zap(me, sky.bolt.x, sky.bolt.y, 2, 14, colors);
  };
  const first = along.length / crack.cells.length;
  p.eyes = dir > 0 ? 'right' : 'left';
  await animate(980, g, t => { leads(first * jerks(t, 4), dir * Math.PI / 2); sky.dim = lerp(0.6, 1, t); });
  await animate(90, g, () => {});
  await animate(230, g, t => { leads(lerp(first, 1, t * t), down); sky.bolt.angle = lerp(dir * Math.PI / 2, down, Math.min(1, t * 2)); });
  const tip = () => ({ x: sky.bolt.x + way[0] * reach, y: sky.bolt.y + way[1] * reach }), { x, y } = spot, end = { x: x - way[0] * reach, y: y - way[1] * reach };
  Object.assign(sky.bolt, { ...end, angle: down });
  await hold.until(g, tip, () => {
    const { cells } = crack, open = crackProp(me, cells, u), t0 = clockNow(), { draw } = open;
    // (Back to where it began, and shut.)
    open.draw = now => { const t = (now - t0) / 460; if (t >= 1) { props.delete(open); return; } open.n = cells.length * (1 - t * t); draw(now); };
    hold.leaves(open);
    hold.leaves(coldBolt(me, tip().x, tip().y, dir));
    zap(me, x, y, 22, 26, colors);
    fx.burst(x, y, s, [...COLD.slice(0, 2), colors[1]], 18, 18, 30, 560);
    hold.unarmed = true;
    sky.bolt = null;
    props.delete(sky);
  }, () => { Object.assign(sky.bolt, { x: end.x + Math.sin(clockNow() / 19) * 0.5 * s, angle: down + 0.05 * Math.sin(clockNow() / 23) }); if (chance(0.5)) zap(me, tip().x, tip().y, 1, 12, colors); });
  const t0 = clockNow();
  p.eyes = 'wide';
  await hold.struck(g, () => { const t = Math.min(1, (clockNow() - t0) / 220); me.rot = -dir * 0.1 * t; p.armR = lerp(0, 0.9, t); });
}

// His own through another god's: the thunderbolt raised, crackling, and he throws it, and the air cracks behind it.
async function throwsThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, weapon = weaponOf(me), a0 = carryAngle(me), colors = lightningOf(me), dir = Math.sign(foe.x - me.x) || me.face || 1, u = Math.ceil(Math.max(2 * s, env.H / 135)), px = itemPx(me, weapon), half = reachOf(px) / 2;
  const middle = px.map(([c, r, tag, ink]) => (ink === undefined ? [c, r + half, tag] : [c, r + half, tag, ink]));      // (it turns about its middle)
  let bolt = null, crack = null, charge = null;
  setShape(me, 'side', 'side', dir);
  try {
    Object.assign(p, { grip: weapon, eyes: 'wide' });
    charge = crackle(me, () => boltTip(me, 0.5), { r: 6, every: 60, colors, sparks: 0.7 });
    const ready = k => {
      holdAt(me, lerp(0, RAISED, k), lerp(a0, 0.5, k));
      me.rot = -dir * 0.12 * k + Math.sin(clockNow() / 16) * 0.012 * k;
      me.tint = c => (c[0] === '#' ? blendHex(c.slice(0, 7), colors[1], 0.32 * k) : c);
    };
    await animate(420, g, t => ready(easeOut(t)));
    await from.comes(g, () => ready(1));
    charge.stop(); charge = null;
    await animate(90, g, t => { holdAt(me, lerp(RAISED, 1.3, t * t), lerp(0.5, Math.PI / 2, t)); me.rot = dir * lerp(-0.12, 0.14, t); });
    p.grip = EMPTY; me.tint = null;
    const start = fist(me), cell = ({ x, y }) => [Math.round(x / u), Math.round(y / u)];
    crack = crackProp(me, [], u);
    let last = null;
    bolt = { kind: 'bolt', owner: me, alpha: 1, x: start.x, y: start.y, s, angle: dir * Math.PI / 2, drawFront(now) { drawTurned(middle, bolt.x, bolt.y, bolt.s, bolt.angle, me.look, now); } };
    props.add(bolt);
    zap(me, start.x, start.y, 10, 16, colors);
    await flies(g, start, from, foe, at => {
      // (It grows as it leaves his hand.)
      const size = lerp(s, GREAT * s, Math.min(1, at.t * 1.3)), back = Math.min(at.far, half * size), q = cell({ x: at.x - at.way[0] * back, y: at.y - at.way[1] * back + rand(-1, 1) * u });
      Object.assign(bolt, { head: at, s: size, x: at.x - at.way[0] * back, y: at.y - at.way[1] * back, angle: Math.atan2(at.way[0], -at.way[1]) });
      last ??= q;
      if (Math.hypot(q[0] - last[0], q[1] - last[1]) >= 3) { crack.cells.push(...linePx(last[0], last[1], q[0], q[1], '')); last = q; crack.n = crack.cells.length; }
      for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: bolt.x + rand(-3, 3) * s, y: bolt.y + rand(-3, 3) * s, vx: rand(-9, 9) * s, vy: rand(-9, 9) * s, life: rand(220, 420), size: rand(0.6, 1.1), color: pick(colors.slice(0, 4)), shrink: true, fade: 1 });
    }, (at, way) => {
      hit(at, way);
      const { x, y } = middleOf(foe);
      flash(me, x, y, 11, 300, colors);
      zap(me, x, y, 26, 30, colors);
      slam(me, foe.x, foe.y, 1);
      if (foe.jump < foe.s) scorch(me, foe.x, foe.y, { wide: 5, life: 1900 });
    });
    props.delete(bolt);
    // The crack shuts behind it, from where it began, and the lightning is back in his hand.
    await animate(420, g, t => { crack.shut = t * t; me.rot = dir * 0.14 * (1 - t); p.armR = 1.3 * (1 - easeInOut(t)); });
    p.grip = null;
    flash(me, fist(me).x, fist(me).y, 4, 200, colors);
    zap(me, fist(me).x, fist(me).y, 8, 13, colors);
  } finally {
    charge?.stop();
    for (const thing of [bolt, crack]) props.delete(thing);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    Object.assign(me, { tint: null, rot: 0 });
  }
}

export default {
  label: 'Skybreaker',
  meets: { lands: 3870, clash },
  ultra: (g, targets, strike) => skybreak(g, targets, strike),
  comes: (g, foe, hold) => skybreak(g, [before(foe, g.me)], null, hold),
  through: throwsThrough,
};
