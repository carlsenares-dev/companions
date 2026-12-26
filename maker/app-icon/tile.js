// The tile itself as the body, its sign on it and the eyes above: the way for an icon whose tile is the character (a face, a
// window, a picture that runs to its edge). Pure.
//   tileDrawing(seen) -> { grid: rows of colors ("#rrggbb" or null), eyes, legs, arms } as a design has them
// seen: what look.js saw in, a tile with a ground.
// The sign is tried at 6 to 12 squares, its lines moved a little so bars and gaps fall on whole squares; the best mix of
// sign, size and place for the eyes wins.
import { toLab } from '../../engine/color.js';
import { boxOf, chroma, clean, hex, pieces, range, toned, unlike } from './look.js';
import { isMirrored, squaresOf } from './squares.js';

const worth = q => q.missed + q.topo * 0.03 + q.moved * 0.02 + q.bentAway * 0.2;
// The sign of a map in squares, `long` on its longer side: the better of the sizes that keep its shape.
function signOf(seen, box, long, lab, around = null) {
  const a = box[2] - box[0] + 1, b = box[3] - box[1] + 1, mirror = isMirrored(seen, box), other = (long * Math.min(a, b)) / Math.max(a, b); let best = null;
  for (const n of new Set([Math.floor(other), Math.ceil(other)])) {
    if (n < 1) continue;
    const [c, r] = a >= b ? [long, n] : [n, long], tried = [true, false].map(even => squaresOf({ map: seen.map, w: seen.w, lab }, box, c, r, { mirror, around, even }));
    // (Lines that were moved have to be worth it: a slanted line is better in even squares.)
    const [got] = tried.sort((p, q) => worth(p) - worth(q));
    got.bent = 3 * Math.abs(Math.log((c / r) / (a / b))); got.cost = got.missed * 30 + got.topo * 0.9 + got.bent; got.long = long;
    if (!best || got.cost < best.cost) best = got;
  }
  return best;
}

const LONGS = [6, 7, 8, 9, 10, 11, 12];
// What a sign costs at a size: how well it can be drawn in so few squares, and that a larger one is seen better, a small companion is
// cuter. (12 squares are 36 pixels on a screen.)
const sizeCost = long => (long < 9 ? (9 - long) * 0.7 : long > 10 ? (long - 10) * 0.3 : 0);

export function tileDrawing(seen) {
  const lab = [clean(seen.bg), ...seen.colors.map(c => clean(c.lab))], hexes = lab.map(hex), box = boxOf(seen.sign, seen.w, seen.h);
  if (!box) return whole(seen, lab, hexes);
  const tries = LONGS.map(long => signOf(seen, box, long, lab)), own = ownEyes(seen, box, hexes), light = lab[0][0] > 0.86 && chroma(lab[0]) < 0.06;
  // How much of the sign is missed at each size, beside the size that has most of it.
  const least = Math.min(...tries.map(t => t.missed)); tries.forEach(t => { t.cost = Math.log2((t.missed + 0.004) / (least + 0.004)) * 1.2 + t.topo * 0.5 + t.bent + t.turns * 0.01; });
  const layouts = own ? ['own'] : ['above', 'bumps'];
  const alike = lab.map(c => unlike(c, light ? [0.87, -0.01, -0.02] : [1, 0, 0]) < 0.17); let best = null;
  for (const layout of layouts) for (const body of BODIES) for (const sign of tries) {
    const got = laid(seen, body, sign, layout, box, light, own, alike); if (got && (!best || got.cost < best.cost)) best = got;
  }
  const { body, x, y, at, layout, eyes } = best, sign = layout === 'own' ? own.without(best.sign) : best.sign, shade = hex(toned(lab[0], light ? -0.1 : -0.09)), { W, H } = body;
  let grid = range(H).map(r => range(W).map(c => (!body.on(c, r) ? null : r === H - 1 ? shade : (seen.under ? hexes[seen.under[Math.min(seen.h - 1, Math.floor(((r + 0.5) * seen.h) / H)) * seen.w + Math.floor(((c + 0.5) * seen.w) / W)]] : null) ?? hexes[0])));
  sign.cells.forEach((n, i) => { const c = x + (i % sign.cols), r = y + ((i / sign.cols) | 0); if (n && n !== 255 && !seen.colors[n - 1].ground && grid[r]?.[c]) grid[r][c] = hexes[n]; });
  if (layout === 'bumps') grid = [range(W).map(c => (at.some(([a]) => c >= a && c <= a + 1) ? hexes[0] : null)), ...grid].map((row, r) => (r === 1 ? row.map((v, c) => v ?? (at.some(([a]) => c >= a - 1 && c <= a + 2) ? hexes[0] : null)) : row));
  return limbs({ grid, eyes: { ...eyes, at } }, lab[0]);
}

// The bodies a sign can be on: tiles of a few sizes, their corners one square short. on(c, r): whether there is a square.
const BODIES = [11, 12, 13, 14].flatMap(W => range(5).map(k => W - 1 + k).map(H => ({ W, H, on: (c, r) => { const k = r === 0 || r === H - 1 ? 1 : 0; return c >= k && c < W - k; } })));

// One way to put a sign and two eyes on a body, and what it costs.
function laid(seen, body, sign, layout, box, light, own, alike) {
  const { W, H, on } = body, x = (W - sign.cols) / 2; if ((W - sign.cols) % 2 || sign.cols > W - 2) return null;
  const wide = W % 2 ? 3 : W > 12 ? 4 : 2, small = layout === 'own' ? 0.4 : 1, dark = seen.bg[0] < 0.36, eyes = light ? { style: 'pupil', white: '#c9d8e4', iris: '#1b2a40' } : dark ? { style: 'pupil', iris: '#53688a' } : { style: 'pupil' }; let best = null;
  const large = Math.log((sign.cols / W) / ((box[2] - box[0] + 1) / (seen.box[2] - seen.box[0] + 1)) / 1.15);
  for (let y = 1; y + sign.rows <= H - 1; y++) {
    const places = layout === 'own' ? [[null, 0]] : layout === 'bumps' ? [[1, wide]] : [1, 2, 3].flatMap(r => [wide - 2, wide, wide + 2].map(g => [r, g]));
    for (const [r, gap] of places) {
      const left = (W - gap - 4) / 2, at = layout === 'own' ? own.at(sign).map(([c, q]) => [c + x, q + y]) : [[left, r], [left + 2 + gap, r]];
      if (gap < 1 && layout !== 'own') continue;
      const eye = new Set(); if (layout !== 'own') for (const [c, q] of at) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) eye.add((q + j - (layout === 'bumps' ? 1 : 0)) * W + c + i);
      // Squares of the sign that lie under an eye, right beside one, or beyond the edge.
      let under = 0, beside = 0, out = 0;
      sign.cells.forEach((n, i) => {
        if (!n || n === 255 || seen.colors[n - 1].ground) return;
        const c = x + (i % sign.cols), q = y + ((i / sign.cols) | 0);
        if (!on(c, q)) out++; else if (eye.has(q * W + c)) under++; else if (alike[n] && eye.size && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => eye.has((q + b) * W + c + a))) beside++;
      });
      if ([...eye].some(k => k >= 0 && !on(k % W, (k / W) | 0) && layout !== 'bumps')) continue;
      // The sign itself, what the eyes hide of it, a body that is large or not square, room above and below, how large the sign is on
      // it beside how large it was, and the eyes away from where they look best.
      const cost = (sign.cost + sizeCost(sign.long) * small + (layout === 'bumps' ? 0.8 : 0)) + under * 0.7 + beside * 0.2 + out * 0.8
        + (Math.max(0, W - 12) * 0.25 + Math.max(0, H + (layout === 'bumps' ? 1 : 0) - 13) * 0.25) * small + Math.abs(H - W) * 0.15
        + Math.abs(y - (H - y - sign.rows - 1) - (layout === 'above' ? 2 + r : layout === 'own' ? 0 : 1)) * 0.12 + Math.max(0, Math.abs(large) - 0.12) * 5 + (layout === 'above' ? Math.abs(gap - wide) * 0.08 + Math.abs(r - 2) * 0.1 : 0);
      if (!best || cost < best.cost) best = { cost, body, sign, x, y, at, layout, eyes: layout === 'own' ? own.eyes(sign) : eyes };
    }
  }
  return best;
}

// Whether the sign has eyes already: two spots alike, side by side in its upper part, as far from its middle on both sides.
function ownEyes(seen, [x0, y0, x1, y1], hexes) {
  const { map, w, h } = seen, a = x1 - x0 + 1, b = y1 - y0 + 1, spots = [], mask = new Uint8Array(w * h);
  const A = seen.box[2] - seen.box[0] + 1, B = seen.box[3] - seen.box[1] + 1;   // (as large as eyes are on the whole of it)
  for (const n of range(seen.colors.length + 1)) {
    for (let i = 0; i < w * h; i++) mask[i] = map[i] === n ? 1 : 0;
    for (const { list, box: [c0, r0, c1, r1] } of pieces(mask, w, h)) {
      const pw = c1 - c0 + 1, ph = r1 - r0 + 1;
      if (pw < A * 0.05 || pw > A * 0.26 || ph < B * 0.05 || ph > B * 0.32 || list.length < pw * ph * 0.6 || pw / ph > 2.2 || ph / pw > 2.6) continue;
      if (c0 < x0 || c1 > x1 || r0 < y0 || r1 > y1) continue;
      spots.push({ n, size: list.length, cx: (c0 + c1) / 2, cy: (r0 + r1) / 2, pw, ph });
    }
  }
  const mid = (seen.box[0] + seen.box[2]) / 2, pairs = [];
  for (const p of spots) for (const q of spots) if (p.cx < q.cx && p.n === q.n && Math.min(p.size, q.size) > 0.75 * Math.max(p.size, q.size) && Math.abs(p.cy - q.cy) < Math.min(B * 0.1, (q.cx - p.cx) * 0.2) && Math.abs(p.cx + q.cx - 2 * mid) < A * 0.1 && (p.cy + q.cy) / 2 < seen.box[1] + B * 0.62 && q.cx - p.cx > p.pw * 1.4) pairs.push([p, q]);
  // (Of several pairs the largest: a shine in each eye or two cheeks are pairs, too.)
  pairs.sort((a, b) => b[0].size - a[0].size); if (pairs[1]?.[0].size > pairs[0]?.[0].size * 0.6) return null;
  if (pairs.length && spots.filter(s => s.size > pairs[0][0].size * 0.5 && s.size < pairs[0][0].size * 2).length > 3) return null;   // (a grid of things)
  // (Three or more in a row are no eyes, and more than one pair neither.)
  if (!pairs.length || spots.filter(s => s.n === pairs[0][0].n && Math.abs(s.cy - pairs[0][0].cy) < B * 0.08 && s.size > pairs[0][0].size * 0.5).length > 2) return null;
  const [p, q] = pairs[0], size = sign => { const f = a / sign.cols, g = b / sign.rows; const ew = Math.max(1, Math.min(4, Math.round((p.pw + q.pw) / 2 / f))), eh = Math.max(1, Math.min(4, Math.round((p.ph + q.ph) / 2 / g))); const c = Math.max(0, Math.round((p.cx + 0.5 - x0) / f - ew / 2)), r = Math.max(0, Math.round((p.cy + 0.5 - y0) / g - eh / 2)); return { ew, eh, c, r, d: sign.cols - c - ew }; };
  // (The shine in a dark eye is white, one on a light face a lighter shade of the eye.)
  const color = hexes[p.n], main = toLab(color), face = toLab(hexes[p.n === 0 ? 1 : 0]), glint = face[0] > 0.85 && main[0] < 0.85 ? hex(toned(main, 0.17)) : main[0] > 0.8 ? '#1b2a40' : '#ffffff';
  return {
    at: sign => { const { c, r, d } = size(sign); return [[c, r], [d, r]]; },
    eyes: sign => { const { ew, eh } = size(sign); return { style: 'bead', w: ew, h: eh, iris: color, color, white: glint }; },
    // The drawing without them: what is around them goes on there, in case they look aside.
    without: sign => { const { c, r, d, ew, eh } = size(sign), cells = sign.cells.slice(), around = new Map(); const spot = (x, y) => (x >= c && x < c + ew || x >= d && x < d + ew) && y >= r && y < r + eh;
      for (let y = r - 1; y <= r + eh; y++) for (let x = c - 1; x <= c + ew; x++) { if (spot(x, y)) continue; const n = x < 0 || y < 0 || x >= sign.cols || y >= sign.rows ? 0 : cells[y * sign.cols + x]; if (n !== p.n) around.set(n, (around.get(n) ?? 0) + 1); }
      const fill = [...around].sort((u, v) => v[1] - u[1])[0]?.[0] ?? 0;
      // (also the squares beside them that were drawn as part of an eye)
      for (let y = r - 1; y <= r + eh; y++) for (let x = 0; x < sign.cols; x++) { const near = (x >= c - 1 && x <= c + ew) || (x >= d - 1 && x <= d + ew); if (y >= 0 && y < sign.rows && near && cells[y * sign.cols + x] === p.n && (p.n !== 0 || spot(x, y))) cells[y * sign.cols + x] = fill; }
      return { ...sign, cells }; },
  };
}

// A tile with nothing on it.
function whole(seen, lab, hexes) {
  const [d] = [12, 13, 14].map(long => signOf(seen, seen.box, long, lab, [0.96, 0, 0])).sort((p, q) => p.missed + p.topo * 0.02 + p.long * 0.004 - q.missed - q.topo * 0.02 - q.long * 0.004), grid = range(d.rows).map(r => range(d.cols).map(c => { const n = d.cells[r * d.cols + c]; return n === 255 ? null : hexes[n]; }));
  // Its eyes go where they hide least: not on what there is little of, not beside white, in the upper half.
  const W = d.cols, H = d.rows, count = {}; d.cells.forEach(n => { count[n] = (count[n] ?? 0) + 1; }); const all = W * H - (count[255] ?? 0), pale = lab.map(c => unlike(c, [1, 0, 0]) < 0.17); let best = null;
  for (let r = 1; r < H * 0.55; r++) for (let gap = W % 2 ? 1 : 2; gap <= W - 6; gap += 2) {
    const left = (W - gap - 4) / 2, at = [[left, r], [left + 2 + gap, r]], cell = (c, q) => d.cells[q * W + c] ?? 255; let cost = Math.abs(r - H * 0.3) * 0.3 + Math.abs(gap - (W % 2 ? 3 : 4)) * 0.25, gone = false;
    for (const [c, q] of at) for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) { const n = cell(c + i, q + j), under = i >= 0 && i < 2 && j >= 0 && j < 2; if (under) { if (n === 255) gone = true; else cost += 0.35 * (1 - count[n] / all); } else if (n === 255) cost += 0.1; else if (pale[n] && (i >= 0 && i < 2 || j >= 0 && j < 2)) cost += 0.25; }
    if (!gone && (!best || cost < best.cost)) best = { cost, at };
  }
  return limbs({ grid, eyes: { style: 'pupil', at: best.at } }, null);
}
// Two legs under it and an arm on either side, in a darker shade of its main color.
function limbs(drawn, main) {
  const { grid } = drawn, W = grid[0].length, H = grid.length, dark = !main ? '#5f6368' : main[0] > 0.86 && chroma(main) < 0.06 ? '#8b919b' : hex(toned(main, main[0] > 0.45 ? -0.2 : 0.18)), cols = [Math.round(W * 0.3), W - 1 - Math.round(W * 0.3)];
  // (Arms start at the edge of the drawing: in a row where the body reaches it on both sides, the closest to where arms belong.)
  const full = range(H).filter(r => r > 1 && r < H - 2 && grid[r][0] && grid[r][W - 1]), want = Math.round(H * 0.6), row = full.sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || b - a)[0] ?? want;
  return { ...drawn, legs: { cols, color: dark }, arms: { row, color: dark } };
}
