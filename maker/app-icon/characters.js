// An app's icon as up to three different characters to pick from. Pure: what look.js saw in, drawings out.
//   charactersFrom(seen, { name, hint, avoid, failed }) -> [{ way, build, clear, why, drawing }], the best first: three, or a few
//   more for where one of them can't be made
//   way: "sign" (the sign itself is the body), "build" (a small creature in the app's colors, with the sign on its front where
//   that is clear so small), "letter" (a letter walks: only where a hint says the sign is one), "tile" (the tile is the body).
//   build: a word for its shape; the three have three different ones. avoid: builds a neighbor in a list has. A creature, small or
//   not, takes another one where there is one. The sign and the tile have one each, so they're there all the same, but behind
//   another that is about as clear.
//   clear: 0..1, how sure the rules are. drawing: { art, palette, eyes, legs, arms } as a design's body has them.
//   hint: words and numbers for what no rule can know (hints.js). failed: is told of the error when one of the ways fails.
import { toLab } from '../../engine/color.js';
import { boxOf, chroma, clean, filled, hex, holesOf, inside, pieces, range, SIDE, solidity, toned, unlike } from './look.js';
import { isMirrored, squaresOf } from './squares.js';
import { LETTERS } from './letters.js';
import { lineFigure, middleLines } from './lines.js';
import { tileDrawing } from './tile.js';

const pale = lab => (lab[0] > 0.78 && chroma(lab) < 0.07) || (lab[0] > 0.9 && chroma(lab) < 0.13);
// A number from a name: the same name always gives the same one.
const chance = (name, salt) => { let h = 2166136261; for (const ch of name + '|' + salt) h = Math.imul(h ^ ch.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// ---------- what is to be drawn: a shape and its few colors ----------
// { mask, box, map: 255 nothing, 1.. a color, lab: the colors by number, main, takes: it has the tile's color, cut: it runs into the tile's edge }
function subjectOf(seen, hint = {}) {
  const { w, h } = seen, n = w * h, map = new Uint8Array(n).fill(255), mask = new Uint8Array(n);
  if (seen.as !== 'tile' || !seen.ground) {                     // a shape of its own: all of it, its ground is one of its colors
    const lab = [null, clean(seen.bg ?? seen.colors[0]?.lab ?? [0.6, 0, 0]), ...seen.colors.map(c => clean(c.lab))];
    for (let i = 0; i < n; i++) if (seen.mask[i] && seen.map[i] !== 255) { mask[i] = 1; map[i] = seen.map[i] + 1; }
    return shaped({ w, h, mask, map, lab, own: true });
  }
  const tile = clean(seen.bg), colors = seen.colors.map(c => ({ ...c, lab: clean(c.lab) })), depth = inside(seen.mask, w, h), near = SIDE * 0.107 + (seen.frame ?? 0);
  // A color of the sign that runs into the tile's edge is a backdrop (a board behind a chess piece), not the thing.
  const share = colors.map((c, k) => { let all = 0, edge = 0; for (let i = 0; i < n; i++) if (seen.sign[i] && seen.map[i] === k + 1) { all++; if (depth[i] < near) edge++; } return { all, edge }; });
  const total = share.reduce((s, q, k) => s + (colors[k].ground ? 0 : q.all), 0) || 1, behind = colors.map((c, k) => !c.ground && share[k].edge > Math.max(10, share[k].all * 0.05));
  const left = share.reduce((s, q, k) => s + (colors[k].ground || behind[k] ? 0 : q.all), 0), cut = behind.some(Boolean) && left < total * 0.35;
  const backdrop = hint.drop === 'pale' && colors.some(c => !c.ground && !pale(c.lab)), use = colors.map((c, k) => !c.ground && (cut || !behind[k]) && !(backdrop && pale(c.lab))), all = share.reduce((s, q, k) => s + (use[k] ? q.all : 0), 0) || 1;
  // A pale sign on a colored tile takes the tile's color; one that has colors keeps them.
  const paleShare = colors.reduce((s, c, k) => s + (use[k] && pale(c.lab) ? share[k].all : 0), 0) / all, takes = paleShare > 0.85 && !pale(tile);
  const lab = takes ? [null, tile, colors.find((c, k) => use[k])?.lab ?? [1, 0, 0]] : [null, ...colors.map(c => c.lab)];
  for (let i = 0; i < n; i++) if (seen.sign[i] && use[seen.map[i] - 1]) { mask[i] = 1; map[i] = takes ? 1 : seen.map[i]; }
  underlined(mask, map, w, h);
  return shaped({ w, h, mask, map, lab, tile, takes, cut });
}
// A straight bar under a sign, as wide as all of it, is the ground it stands on (a line under a pen), not part of the thing.
function underlined(mask, map, w, h) {
  const b = boxOf(mask, w, h); if (!b) return; const [x0, y0, x1, y1] = b, bw = x1 - x0 + 1, bh = y1 - y0 + 1, wide = y => { let a = -1, z = -1, n = 0; for (let x = x0; x <= x1; x++) if (mask[y * w + x]) { if (a < 0) a = x; z = x; n++; } return { span: z - a + 1, n }; };
  let top = y1 + 1; while (top - 1 > y0 && wide(top - 1).n > bw * 0.6) top--;
  const bar = y1 + 1 - top; if (!bar || bar > bh * 0.16) return;
  let over = 0; for (let y = Math.max(y0, top - Math.ceil(bh * 0.1)); y < top - 2; y++) over = Math.max(over, wide(y).n); if (over > bw * 0.45) return;
  for (let y = top - 2; y <= y1; y++) for (let x = x0; x <= x1; x++) { mask[y * w + x] = 0; map[y * w + x] = 255; }
}
// Only its large pieces (specks and a small second piece don't make a body), and what it is like.
function shaped(s) {
  const { w, h, mask, map } = s, all = pieces(mask, w, h, true), sum = all.reduce((a, p) => a + p.list.length, 0);
  if (!all.length) return { ...s, box: null };
  const keep = all.filter((p, k) => k === 0 || (p.list.length > sum * 0.12 && all[0].list.length < sum * 0.55));
  for (const p of all) if (!keep.includes(p)) for (const i of p.list) { mask[i] = 0; map[i] = 255; }
  return measured({ ...s, parts: keep.length, kept: keep.reduce((a, p) => a + p.list.length, 0) / sum });
}
function measured(s) {
  const { w, h, mask, map } = s, box = [w, h, -1, -1], count = {}; let on = 0, sx = 0, sy = 0;
  for (let i = 0; i < w * h; i++) if (mask[i]) { on++; count[map[i]] = (count[map[i]] ?? 0) + 1; const x = i % w, y = (i / w) | 0; sx += x; sy += y; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  if (!on) return { ...s, box: null };
  const main = +Object.entries(count).sort((a, b) => b[1] - a[1])[0][0], d = inside(mask, w, h), v = []; for (let i = 0; i < w * h; i++) if (mask[i]) v.push(d[i]); v.sort((a, b) => a - b);
  const full = filled(mask, w, h); let whole = 0; for (const f of full) whole += f;
  return { ...s, box, on, main, count, center: [sx / on, sy / on], thick: 2.5 * v[Math.floor(v.length * 0.8)], solid: solidity(mask, w, h), fullSolid: solidity(full, w, h), holes: (whole - on) / whole, colors: Object.keys(count).length };
}

// A long thin thing that lies slanted is stood upright, its thinner end up (a pen, a rocket, a brush).
function upright(s, hint) {
  if (!s.box || hint.turn === 'no') return s;
  const { w, h, mask, map } = s, [cx, cy] = s.center; let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < w * h; i++) if (mask[i]) { const x = (i % w) - cx, y = ((i / w) | 0) - cy; xx += x * x; yy += y * y; xy += x * y; }
  const t = Math.atan2(2 * xy, xx - yy) / 2, big = (xx + yy) / 2 + Math.hypot((xx - yy) / 2, xy), small = (xx + yy) / 2 - Math.hypot((xx - yy) / 2, xy), long = Math.sqrt(big / Math.max(1, small));
  const lean = Math.abs(Math.abs(t) - Math.PI / 2);            // how far its long axis is from upright
  if (hint.turn !== 'up' && (long < 3.2 || lean < 0.3 || lean > 1.3)) return s;
  // Turn it by the smaller angle that makes the axis upright; then see which end is thinner.
  let by = t > 0 ? Math.PI / 2 - t : -Math.PI / 2 - t;
  const turned = angle => { const m = new Uint8Array(w * h), p = new Uint8Array(w * h).fill(255), c = Math.cos(angle), q = Math.sin(angle); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.round(w / 2 + (x - w / 2) * c + (y - h / 2) * q + cx - w / 2), v = Math.round(h / 2 - (x - w / 2) * q + (y - h / 2) * c + cy - h / 2); if (u >= 0 && v >= 0 && u < w && v < h && mask[v * w + u]) { m[y * w + x] = 1; p[y * w + x] = map[v * w + u]; } } return { m, p }; };
  let { m, p } = turned(by); const rows = []; for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) n += m[y * w + x]; if (n) rows.push(n); }
  const third = Math.max(1, Math.floor(rows.length / 3)), top = rows.slice(0, third).reduce((a, b) => a + b, 0), bottom = rows.slice(-third).reduce((a, b) => a + b, 0);
  if (top > bottom * 1.15) ({ m, p } = turned(by + Math.PI));
  return measured({ ...s, mask: m, map: p, turned: true });
}

// Lines thinner than `least` pixels get that wide, so they don't break up or vanish in squares.
function thickened(s, least) {
  const { w, h, mask, map } = s, n = w * h, d = inside(mask, w, h), r = least / 2, notCore = new Uint8Array(n);
  for (let i = 0; i < n; i++) notCore[i] = mask[i] && d[i] > r ? 0 : 1;
  const toCore = inside(notCore, w, h, false), notThin = new Uint8Array(n).fill(1); let sum = 0, count = 0;
  for (let i = 0; i < n; i++) if (mask[i] && toCore[i] > r + 1.5) { notThin[i] = 0; sum += d[i]; count++; }
  if (count < s.on * 0.04) return s;
  const width = (4 * sum) / count, grow = (least - width) / 2; if (grow < 0.6) return s;
  const toThin = inside(notThin, w, h, false), mask2 = mask.slice(), map2 = map.slice();
  for (let i = 0; i < n; i++) if (!mask[i] && toThin[i] <= grow) { mask2[i] = 1; map2[i] = s.main; }
  return { ...s, mask: mask2, map: map2, grown: grow };
}
// The gaps near its middle closed, so a face has room there (the rays of a burst grow together).
function closedMiddle(s, by) {
  const { w, h, mask, map } = s, n = w * h, not = new Uint8Array(n), [x0, y0, x1, y1] = s.box, far = Math.max(x1 - x0, y1 - y0) * 0.3;
  for (let i = 0; i < n; i++) not[i] = mask[i] ? 0 : 1;
  const to = inside(not, w, h, false), wide = new Uint8Array(n); for (let i = 0; i < n; i++) wide[i] = to[i] <= by ? 1 : 0;
  const deep = inside(wide, w, h), mask2 = mask.slice(), map2 = map.slice(); let added = 0;
  for (let i = 0; i < n; i++) if (!mask[i] && wide[i] && deep[i] > by && Math.hypot((i % w) - s.center[0], ((i / w) | 0) - s.center[1]) < far) { mask2[i] = 1; map2[i] = s.main; added++; }
  return added ? { ...s, mask: mask2, map: map2 } : null;
}

// ---------- a shape in squares ----------
// A shape of one piece of work: each square is on when more than half of it is. least: how many squares a line is wide at least.
// { grid: rows of color numbers (0 nothing), W, H, missed, topo, mirror, grown }
function inSquares(s0, long, least) {
  const [a0, b0] = [s0.box[2] - s0.box[0] + 1, s0.box[3] - s0.box[1] + 1], cell = Math.max(a0, b0) / long, s = thickened(s0, cell * least * 1.05), { w, h, mask, map } = s;
  const [x0, y0, x1, y1] = boxOf(mask, w, h), a = x1 - x0 + 1, b = y1 - y0 + 1, mirror = isMirrored({ map, w }, [x0, y0, x1, y1]);
  const sat = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sat[(y + 1) * (w + 1) + x + 1] = mask[y * w + x] + sat[y * (w + 1) + x + 1] + sat[(y + 1) * (w + 1) + x] - sat[y * (w + 1) + x];
  const sum = (u0, v0, u1, v1) => { const X0 = Math.max(0, Math.min(w, Math.round(u0))), X1 = Math.max(0, Math.min(w, Math.round(u1))), Y0 = Math.max(0, Math.min(h, Math.round(v0))), Y1 = Math.max(0, Math.min(h, Math.round(v1))); return sat[Y1 * (w + 1) + X1] - sat[Y0 * (w + 1) + X1] - sat[Y1 * (w + 1) + X0] + sat[Y0 * (w + 1) + X0]; };
  const wantPieces = pieces(mask, w, h, true).filter(p => p.list.length > cell * cell * 0.5).length, wantHoles = holesOf(mask, w, h).list.filter(p => p.list.length > cell * cell * 0.7).length;
  let best = null;
  for (const W of new Set([Math.max(1, Math.round(a / cell)), Math.max(1, Math.ceil(a / cell - 0.25))])) for (const H of new Set([Math.max(1, Math.round(b / cell)), Math.max(1, Math.ceil(b / cell - 0.25))])) {
    const fx = a / W, fy = b / H, cov = new Float64Array(W * H), cells = new Uint8Array(W * H);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) cov[r * W + c] = sum(x0 + c * fx, y0 + r * fy, x0 + (c + 1) * fx, y0 + (r + 1) * fy) / (fx * fy);
    if (mirror) for (let r = 0; r < H; r++) for (let c = 0; c < W / 2; c++) { const m = (cov[r * W + c] + cov[r * W + W - 1 - c]) / 2; cov[r * W + c] = cov[r * W + W - 1 - c] = m; }
    for (let i = 0; i < W * H; i++) cells[i] = cov[i] >= 0.5 ? 1 : 0;
    // It hangs together by sides, not by corners: where two squares only touch at a corner, the fuller one beside them is on too.
    for (let again = 0; again < 2; again++) for (let r = 0; r < H - 1; r++) for (let c = 0; c < W - 1; c++) {
      const p = r * W + c, q = p + 1, u = p + W, v = u + 1;
      for (const [on1, on2, off1, off2] of [[p, v, q, u], [q, u, p, v]]) if (cells[on1] && cells[on2] && !cells[off1] && !cells[off2]) { const pick = cov[off1] >= cov[off2] ? off1 : off2; if (cov[pick] > 0.12) { cells[pick] = 1; if (mirror) cells[((pick / W) | 0) * W + W - 1 - (pick % W)] = 1; } }
    }
    // A square alone, without one at any of its sides, is a stray.
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const i = r * W + c; if (cells[i] && !(c && cells[i - 1]) && !(c < W - 1 && cells[i + 1]) && !(r && cells[i - W]) && !(r < H - 1 && cells[i + W])) cells[i] = 0; }
    let miss = 0, area = 0; for (let i = 0; i < W * H; i++) { miss += cells[i] ? 1 - cov[i] : cov[i]; area += cov[i]; }
    const gotPieces = pieces(cells, W, H, true).length, gotHoles = holesOf(cells, W, H).list.length, topo = Math.abs(gotPieces - wantPieces) + Math.abs(gotHoles - wantHoles);
    const cost = miss / Math.max(1, area) + topo * 0.12 + 0.6 * Math.abs(Math.log(fx / fy));
    if (!best || cost < best.cost) best = { cost, W, H, cells, missed: miss / Math.max(1, area), topo, fx, fy };
  }
  // Each square's color: the one most of its pixels have.
  const { W, H, cells, fx, fy } = best, grid = range(H).map(r => range(W).map(c => {
    if (!cells[r * W + c]) return 0; const count = {};
    for (let y = Math.round(y0 + r * fy); y < Math.round(y0 + (r + 1) * fy); y++) for (let x = Math.round(x0 + c * fx); x < Math.round(x0 + (c + 1) * fx); x++) { const m = map[y * w + x]; if (m !== 255) count[m] = (count[m] ?? 0) + 1; }
    const top = Object.entries(count).sort((p, q) => q[1] - p[1])[0]; return top ? +top[0] : s.main;
  }));
  if (mirror) for (const row of grid) for (let c = 0; c < W / 2; c++) if (row[c] && row[W - 1 - c] && s.colors === 1) row[W - 1 - c] = row[c];
  return trimmed({ grid, missed: best.missed, topo: best.topo, mirror, grown: s.grown ?? 0 });
}
// A shape of several colors: squares fitted to the picture (squares.js), which keeps bars and gaps of colors.
function inSquaresOfColors(s, long) {
  const [x0, y0, x1, y1] = s.box, a = x1 - x0 + 1, b = y1 - y0 + 1, light = s.lab[s.main][0] > 0.7, around = light ? [0.35, 0, 0] : [0.97, 0, 0], mirror = isMirrored({ map: s.map, w: s.w }, s.box), other = (long * Math.min(a, b)) / Math.max(a, b); let best = null;
  for (const m of new Set([Math.max(1, Math.round(other)), Math.ceil(other)])) {
    const [c, r] = a >= b ? [long, m] : [m, long];
    for (const even of [true, false]) { const got = squaresOf({ map: s.map, w: s.w, lab: s.lab }, s.box, c, r, { mirror, around, even }); got.cost = got.missed * 30 + got.topo * 0.9 + 3 * Math.abs(Math.log((c / r) / (a / b))) + (even ? 0 : got.moved * 0.5); if (!best || got.cost < best.cost) best = got; }
  }
  const { cols: W, rows: H, cells } = best, grid = range(H).map(r => range(W).map(c => (cells[r * W + c] === 255 ? 0 : cells[r * W + c])));
  return trimmed({ grid, missed: best.missed * 0.5, topo: best.topo * 0.3, mirror, grown: 0 });
}
function trimmed(g) {
  let { grid } = g; const empty = row => row.every(v => !v);
  while (grid.length > 1 && empty(grid[0])) grid = grid.slice(1); while (grid.length > 1 && empty(grid.at(-1))) grid = grid.slice(0, -1);
  while (grid[0].length > 1 && grid.every(r => !r[0])) grid = grid.map(r => r.slice(1)); while (grid[0].length > 1 && grid.every(r => !r.at(-1))) grid = grid.map(r => r.slice(0, -1));
  return { ...g, grid, W: grid[0].length, H: grid.length };
}

// ---------- eyes ----------
const on = (grid, c, r) => !!grid[r]?.[c];
// Two small dark eyes where they have room: both on the body with body all around, level, in its upper part.
// Else two big ones (white with a pupil) that sit on what is there. Else one. { at, big, color: the number under them }
function eyesFor(grid, { mirror = false, one = false, low = 0, near = null } = {}) {
  const H = grid.length, W = grid[0].length, mid = (W - 1) / 2; let best = null;
  const room = (c, r) => { let n = 0; for (let y = r - 1; y <= r + 2; y++) for (let x = c - 1; x <= c + 1; x++) if (on(grid, x, y)) n++; return n; };
  const same = (c, r) => grid[r][c] && grid[r + 1]?.[c] === grid[r][c];
  if (!one) for (let r = 1; r + 2 <= H - 1 && r < H * 0.6 + low; r++) for (let c1 = 1; c1 < W - 3; c1++) for (let c2 = c1 + 2; c2 < W - 1 && c2 - c1 <= 7; c2++) {
    if (!same(c1, r) || !same(c2, r) || grid[r][c1] !== grid[r][c2]) continue;
    const off = Math.abs(c1 + c2 - 2 * mid) / 2; if (Math.min(room(c1, r), room(c2, r)) < 12 || (mirror && off > 0.01)) continue;
    const gap = c2 - c1 - 1, want = W >= 13 ? 4 : W >= 10 ? 3 : 2; let through = 0; for (let x = c1 + 1; x < c2; x++) if (grid[r][x] !== grid[r][c1]) through++;
    const cost = Math.abs(r - Math.max(1, Math.round(H * 0.28))) * 0.5 + Math.abs(gap - want) * 0.6 + off * 0.5 + through * 0.5;
    if (!best || cost < best.cost) best = { cost, at: [[c1, r], [c2, r]], big: false, color: grid[r][c1] };
  }
  if (best) return best;
  // Big ones: each lies on the body with at least half of itself, as high as can be. (None begins left of the drawing: a design
  // can't have that.)
  const over = (c, r) => [[0, 0], [1, 0], [0, 1], [1, 1]].filter(([x, y]) => on(grid, c + x, r + y)).length;
  if (!one) for (let r = 0; r + 2 <= H && r < H * 0.6 + low; r++) for (let c1 = 0; c1 < W - 3; c1++) for (let c2 = c1 + 3; c2 < W && c2 - c1 <= 9; c2++) {
    const a = over(c1, r), b = over(c2, r), off = Math.abs(c1 + c2 + 1 - 2 * mid) / 2; if (Math.min(a, b) < 2 || (mirror && off > 0.01)) continue;
    const cost = (near ? Math.hypot((c1 + c2 + 1) / 2 - near[0], r + 0.5 - near[1]) * 0.5 : r * 0.6) + (8 - a - b) * 0.7 + off * (near ? 0.15 : 0.6) + Math.abs(c2 - c1 - 4) * 0.15;
    if (!best || cost < best.cost) best = { cost, at: [[c1, r], [c2, r]], big: true };
  }
  if (best && best.cost < 6) return best;
  // One: small where there is room (a thing seen from the side), else a big one on its top.
  best = null;
  for (let r = 1; r + 2 <= H - 1 && r < H * 0.6; r++) for (let c = 1; c < W - 1; c++) { if (!same(c, r) || room(c, r) < 12) continue; const cost = r + Math.abs(c - mid) * 0.2; if (!best || cost < best.cost) best = { cost, at: [[c, r]], big: false, color: grid[r][c] }; }
  if (best) return best;
  for (let r = 0; r + 2 <= H; r++) for (let c = 0; c < W - 1; c++) { const a = over(c, r); if (a < 3) continue; const cost = r + Math.abs(c + 0.5 - mid) * 0.3 + (4 - a); if (!best || cost < best.cost) best = { cost, at: [[c, r]], big: true }; }
  return best;
}
const darkOf = lab => (lab[0] > 0.5 ? hex([Math.max(0.16, lab[0] - 0.52), lab[1] * 0.6, lab[2] * 0.6]) : '#FFFFFF');
const eyeDesign = (found, lab) => {
  if (found.big) return { style: 'pupil', at: found.at, ...(lab && lab[0] > 0.86 ? { white: '#c9d8e4', iris: '#1b2a40' } : {}) };
  const color = darkOf(lab); return { style: 'bead', w: 1, h: 2, iris: color, white: color, at: found.at };
};

// ---------- legs and arms ----------
// What it stands on: its own feet (two ends at the bottom, or one point), else two short legs under it.
function limbsFor(grid, lab, { arms = 'auto', legs = 'auto', solid = 1 } = {}) {
  const H = grid.length, W = grid[0].length, L = lab[0], tone = hex(toned(lab, L > 0.86 && chroma(lab) < 0.06 ? -0.38 : L > 0.45 ? -0.2 : 0.2));
  const runs = r => { const out = []; let a = -1; for (let c = 0; c <= W; c++) { if (on(grid, c, r)) { if (a < 0) a = c; } else if (a >= 0) { out.push([a, c - 1]); a = -1; } } return out; };
  const last = runs(H - 1), wide = last.reduce((s, [a, b]) => s + b - a + 1, 0);
  let leg;
  if (legs === 'none' || legs === 'floats') leg = { style: 'none', length: legs === 'floats' ? 2 : 0 };
  else if (last.length >= 2 && last.at(-1)[0] - last[0][1] >= 2) leg = { style: 'none', length: 0 };                       // its own feet
  else if (wide <= Math.max(2, W * 0.34) && H >= W * 1.2) leg = { style: 'none', length: 0 };                                // a point: it stands on it
  else { const [a, b] = last[0], w = b - a + 1, inset = w >= 9 ? Math.round(w * 0.22) : w >= 5 ? 1 : 0; leg = { cols: [a + inset, b - inset], color: tone }; if (leg.cols[1] - leg.cols[0] < 2) leg = { cols: [Math.max(0, a - (w < 2 ? 1 : 0)), Math.min(W - 1, b + (w < 3 ? 1 : 0))], color: tone }; }
  // Arms: only on a compact body, in a row where it reaches both sides.
  let arm = { style: 'none' };
  if (arms !== 'none' && (arms === 'yes' || solid > 0.8) && W >= 7 && leg.cols) {
    const rows = range(H).filter(r => r > 1 && r < H - 1 && grid[r][0] && grid[r][W - 1]), want = Math.round(H * 0.62), row = rows.sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || b - a)[0];
    if (row !== undefined) arm = { row, color: tone };
  }
  return { legs: leg, arms: arm };
}

// ---------- a drawing from a grid of color numbers ----------
// Two tones on every body, as the companions drawn by hand have: a square with nothing under it or nothing to its right is a
// shade darker, and one square top left is lighter where the body is wide enough for it. Small patches stay flat.
function shaded(grid, lab) {
  const H = grid.length, W = grid[0].length, count = {}; for (const n of grid.flat()) if (n) count[n] = (count[n] ?? 0) + 1;
  const all = Object.values(count).reduce((a, b) => a + b, 0), tones = new Map(), out = grid.map(row => [...row]);
  const tone = (n, by) => { const key = n + ':' + by; if (!tones.has(key)) tones.set(key, lab.push(toned(lab[n], by)) - 1); return tones.get(key); };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const n = grid[r][c]; if (!n || count[n] < Math.max(8, all * 0.2)) continue;
    if (!on(grid, c, r + 1) || !on(grid, c + 1, r)) out[r][c] = tone(n, lab[n][0] > 0.86 ? -0.15 : lab[n][0] < 0.3 ? 0.09 : -0.09);
  }
  const main = +Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  if (count[main] >= 40) search: for (let r = 1; r < H * 0.4; r++) for (let c = 1; c < W * 0.5; c++) {
    let room = true; for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 2; x++) if (grid[y]?.[x] !== main) room = false;
    if (room && !on(grid, c - 2, r - 1)) { out[r][c] = out[r][c + 1] = tone(main, lab[main][0] > 0.86 ? 0 : 0.1); break search; }
  }
  return out;
}
const LETTER = 'ABCDFGHJLMNPQRSTUVXYZabcdfghjlmnpqrstuvxyz';
function drawingOf(grid0, lab0, eyes, limbs, { shade = true } = {}) {
  const lab = [...lab0], grid = shade ? shaded(grid0, lab) : grid0, used = [...new Set(grid.flat().filter(Boolean))], letter = new Map(used.map((n, k) => [n, LETTER[k]]));
  return { art: grid.map(row => row.map(n => (n ? letter.get(n) ?? '.' : '.')).join('')), palette: Object.fromEntries(used.filter(n => letter.get(n)).map(n => [letter.get(n), hex(lab[n])])), eyes, ...limbs };
}

// ---------- way 1: the sign itself is the body ----------
// Null where it has no place for eyes, as when its lines are so fine that nothing of them is left in squares.
function signWay(subject0, hint) {
  const subject = upright(subject0, hint); if (!subject.box) return null;
  const [x0, y0, x1, y1] = subject.box, dim = Math.max(x1 - x0 + 1, y1 - y0 + 1), many = subject.colors > 1;
  // So large that its lines are about two squares wide, between 10 and 14 squares; a solid thing is small.
  const wish = Math.max(many ? 10 : 9, Math.min(14, Math.round((2.2 * dim) / subject.thick))), longs = hint.size ? [hint.size] : [...new Set([wish, Math.min(14, wish + 1), Math.min(14, wish + 2)])];
  const drawn = (s, long) => (many ? inSquaresOfColors(s, long) : inSquares(s, long, s.holes > 0.05 ? 1 : 1.6));
  let best = null;
  for (const long of longs) { const g = drawn(subject, long); g.long = long; g.all = g.missed + g.topo * 0.12 + (long - wish) * 0.012; if (!best || g.all < best.all) best = g; }
  let found = eyesFor(best.grid, { mirror: best.mirror, one: hint.eyes === 'one' });
  // No room for a face: the gaps in its middle are closed (a burst's rays grow together there).
  if (!many && (!found || found.big) && hint.eyes !== 'one' && subject.holes < 0.05) {
    const cell = dim / best.long, closed = closedMiddle(subject, cell * 1.1);
    if (closed) { const g = drawn(measured(closed), best.long), f = eyesFor(g.grid, { mirror: g.mirror }); if (f && !f.big) { g.long = best.long; g.closed = true; best = g; found = f; } }
  }
  let { grid } = best; const lab = subject.lab;
  // A solid shape that took the tile's color shows its holes in the sign's own color (the pale disc with the tile showing through).
  let holed = false;
  if (subject.takes && subject.fullSolid > 0.75 && subject.holes > 0.08) { const W = best.W, H = best.H, flat = Uint8Array.from(grid.flat().map(v => (v ? 1 : 0))), { mask } = holesOf(flat, W, H); grid = grid.map((row, r) => row.map((v, c) => (mask[r * W + c] ? 2 : v))); holed = true; found = eyesFor(grid, { mirror: best.mirror }) ?? found; }
  if (!found) return null;
  const under = !found.big ? lab[found.color] : lab[subject.main], limbs = limbsFor(grid, lab[subject.main], { solid: subject.solid, arms: hint.arms, legs: hint.legs });
  // How sure: what was missed in squares, pieces lost or grown together, no place for small eyes, more than one piece, cut by the edge.
  let clear = 1 - Math.min(0.3, best.missed * (many ? 2.2 : 0.8)) - Math.min(0.4, best.topo * 0.13) - (found.big ? 0.1 : 0) - (subject.parts > 1 ? 0.3 : 0) - (subject.kept < 0.9 ? 0.2 : 0) - (subject.cut ? 0.45 : 0) - (subject.on < SIDE * SIDE * 0.035 ? 0.3 : 0) - (subject.thick < dim * 0.1 ? 0.3 : 0);
  if (hint.unclear || Math.min(grid.length, grid[0].length) < 4) clear = Math.min(clear, 0.2);   // (a body under four squares is none)
  const shape = subject.own && subject.solid > 0.93 ? 'block' : limbs.legs.cols ? (limbs.arms.row !== undefined ? 'legs-arms' : 'legs') : 'own-feet';
  return { way: 'sign', build: 'sign-' + shape, clear: Math.max(0, clear), drawing: drawingOf(grid, lab, eyeDesign(found, under), limbs), drawn: { grid, lab, found, under, main: subject.main },
    why: `sign ${best.long} missed ${best.missed.toFixed(3)} topo ${best.topo.toFixed(1)}${best.grown ? ' grown ' + best.grown.toFixed(1) : ''}${best.closed ? ' closed' : ''}${holed ? ' holes' : ''}${subject.turned ? ' turned' : ''}${subject.cut ? ' cut' : ''}` };
}

// ---------- way 2: a small creature in the app's colors, the sign on its front ----------
// Its outline, W by H squares, by how round each corner is; then what makes each build itself.
const corner = (r, i) => (i >= r ? 0 : Math.round(r - Math.sqrt(Math.max(0, r * r - (r - i - 0.5) ** 2))));
const rounded = (W, H, top, bottom = top) => range(H).map(r => { const k = Math.max(corner(top, r), corner(bottom, H - 1 - r)); return range(W).map(c => (c >= k && c < W - k ? 1 : 0)); });
const BUILDS = {
  round: (W, H) => ({ grid: rounded(W, H, Math.floor(Math.min(W, H) / 2)), legs: 'two', arms: 'yes' }),
  pill: (W, H) => ({ grid: rounded(W, H, 2), legs: 'two', arms: 'yes' }),
  egg: (W, H) => ({ grid: rounded(W, H, Math.min(5, Math.floor(W / 2)), 3), legs: 'two', arms: 'none' }),
  ghost: (W, H) => { const grid = rounded(W, H + 1, Math.min(4, Math.floor(W / 2)), 0); for (let c = 0; c < W; c++) if ((c + (W % 3 === 2 ? 1 : 0)) % 3 === 2) grid[H][c] = 0; return { grid, legs: 'floats', arms: 'none' }; },
  tooth: (W, H) => { const grid = rounded(W, H, 2, 1), mid = (W - 1) / 2; for (let c = Math.floor(mid); c <= Math.ceil(mid); c++) grid[0][c] = 0; const root = k => range(W).map(c => ((c >= 1 + k && c <= 3) || (c >= W - 4 && c <= W - 2 - k) ? 1 : 0)); return { grid: [...grid, root(0), root(1)], legs: 'none', arms: 'none' }; },
  four: (W, H) => { const grid = rounded(W, H, 2, 1), legs = range(W).map(c => (c === 1 || c === 2 || c === W - 2 || c === W - 3 || (W >= 11 && (c === 4 || c === 5 || c === W - 5 || c === W - 6)) ? 1 : 0)); return { grid: [...grid, legs, legs], legs: 'none', arms: 'none' }; },
};
// The sign small, for a front: one color, one piece, and the smallest size at which nothing of it is lost.
function smallSign(subject) {
  if (!subject.box || subject.cut || subject.parts > 1 || subject.colors > 1 || subject.solid > 0.93) return null;
  for (let long = 6; long <= 8; long++) { const g = inSquaresOfColors(subject, long); g.long = long; if (g.topo === 0 && g.missed < 0.045 && pieces(Uint8Array.from(g.grid.flat().map(v => (v ? 1 : 0))), g.W, g.H, true).length === 1) return g; }
  return null;
}
// The sign's own drawing in another build: as a big head on a small body, hovering, or on four legs.
function otherBuild(sign, kind) {
  const { grid: g0, lab: lab0, found, under, main } = sign.drawn, H = g0.length, W = g0[0].length, lab = [...lab0], body = lab[main], tone = lab.push(toned(body, body[0] > 0.5 ? -0.16 : 0.16)) - 1;
  const cols = range(W).filter(c => g0[H - 1][c]), a = cols[0], b = cols.at(-1);
  let grid = g0.map(r => [...r]), limbs;
  if (kind === 'head') {
    if (found.big || W > 14 || H > 14) return null;
    const mid = (W - 1) / 2, bw = Math.max(4, Math.min(7, Math.round(W * 0.45))) + ((Math.max(4, Math.min(7, Math.round(W * 0.45))) - W) % 2 ? 1 : 0), x = Math.round(mid - (bw - 1) / 2);
    if (!range(bw).some(k => g0[H - 1][x + k])) return null;
    for (let r = 0; r < 3; r++) grid.push(range(W).map(c => (c >= x && c < x + bw && !(r === 2 && (c === x || c === x + bw - 1) && bw > 4) ? tone : 0)));
    limbs = limbsFor(grid, lab[tone], { arms: 'none' });
  } else if (kind === 'four') {
    if (b - a + 1 < 6 || cols.length < (b - a + 1) * 0.8 || W < H) return null;
    const at = new Set([a, a + 1, b - 1, b, ...(b - a + 1 >= 10 ? [a + 3, a + 4, b - 4, b - 3] : [])]), legs = range(W).map(c => (at.has(c) ? tone : 0)); grid.push(legs, legs);
    limbs = { legs: { style: 'none', length: 0 }, arms: { style: 'none' } };
  } else limbs = { legs: { style: 'none', length: 3 }, arms: { style: 'none' } };   // hovering
  return { way: 'sign', build: kind, clear: sign.clear - 0.06, drawing: drawingOf(grid, lab, eyeDesign(found, under), limbs), why: kind };
}
function buildWay(seen, subject, name, hint, avoid, small) {
  const tile = seen.as === 'tile' && seen.bg ? clean(seen.bg) : null, mainSign = subject.box ? subject.lab[subject.main] : null;
  // Its color: the tile's when that has one, else the sign's.
  const body = tile && !pale(tile) ? tile : mainSign && !pale(mainSign) ? mainSign : tile ?? mainSign ?? [0.6, 0, 0];
  const lab = [null, body, toned(body, body[0] > 0.5 ? -0.12 : 0.12)], ew = small?.W ?? 0, eh = small?.H ?? 0;
  // Where the eyes go: beside a tall narrow sign, else above it.
  const beside = small && ew <= 5 && eh >= 6, W = !small ? 10 + Math.floor(chance(name, 'w') * 3) : beside ? ew + 6 : Math.max(ew + 4, 9) + ((Math.max(ew + 4, 9) - ew) % 2), H = !small ? 9 + Math.floor(chance(name, 'h') * 4) : beside ? eh + 3 : eh + 6;
  const fits = beside ? ['tooth', 'pill', 'ghost', 'egg'] : W > H + 2 ? ['four', 'pill', 'round'] : ['round', 'pill', 'ghost', 'egg', 'four', 'tooth'];
  const free = fits.filter(b => !avoid.includes(b)), pool = free.length ? free : fits, kind = hint.build && BUILDS[hint.build] ? hint.build : pool[Math.floor(chance(name, 'build') * pool.length)], made = BUILDS[kind](W, H), grid = made.grid;
  const ox = Math.floor((W - ew) / 2), oy = beside ? 1 : 5, eyeRow = beside ? oy + Math.max(0, Math.floor(eh / 2) - 1) : 2, eyesAt = beside ? [[1, eyeRow], [W - 2, eyeRow]] : [[Math.floor(W / 2) - 2 - (W >= 12 ? 1 : 0), eyeRow], [Math.ceil(W / 2) + 1 + (W >= 12 ? 1 : 0), eyeRow]];
  let note = 'plain', clear = 0.3;
  if (small) {
    const front = subject.own ? null : subject.takes ? subject.lab[2] : null;
    small.grid.forEach((row, r) => row.forEach((n, c) => { if (!n || !grid[oy + r]?.[ox + c]) return; let color = front ?? subject.lab[n]; if (unlike(color, body) < 0.12) color = [1, 0, 0]; let k = lab.findIndex((q, i) => i && unlike(q, color) < 0.02); if (k < 0) k = lab.push(color) - 1; grid[oy + r][ox + c] = k; }));
    note = `sign ${small.long} missed ${small.missed.toFixed(3)}`; clear = 0.78 - small.missed * 1.2;
  } else {
    // No clear sign: a lighter front, so it isn't one flat patch.
    const a = Math.floor(H * 0.5), b = H - 2; for (let r = a; r <= b; r++) for (let c = 2 + (r === a || r === b ? 1 : 0); c < W - 2 - (r === a || r === b ? 1 : 0); c++) if (grid[r][c]) grid[r][c] = 2;
  }
  const dark = darkOf(body), eyes = { style: 'bead', w: 1, h: 2, iris: dark, white: dark, at: eyesAt }, limbs = limbsFor(grid, body, { arms: made.arms, legs: made.legs === 'two' ? 'auto' : made.legs });
  return { way: 'build', build: kind, clear: Math.max(0, clear), drawing: drawingOf(grid, lab, eyes, limbs), why: `${kind}: ${note}` };
}

// ---------- way 3: a letter that walks ----------
function letterWay(seen, subject, hint) {
  const rows = LETTERS[String(hint.letter).toUpperCase()]; if (!rows) return null;
  const tile = seen.as === 'tile' && seen.bg ? clean(seen.bg) : null, strong = subject.box ? Object.entries(subject.count).filter(([, n]) => n > subject.on * 0.15).map(([k]) => subject.lab[k]).sort((p, q) => chroma(q) - q[0] * 0.35 - chroma(p) + p[0] * 0.35)[0] : null, body = tile && !pale(tile) ? tile : strong && !pale(strong) ? strong : [0.45, 0, 0];
  const grid = rows.map(row => [...row].map(c => (c === '#' ? 1 : 0))), found = eyesFor(grid, { low: 2 }), limbs = limbsFor(grid, body, { arms: 'none' });
  return { way: 'letter', build: 'letter', clear: 0.85, drawing: drawingOf(grid, [null, body], eyeDesign(found, body), limbs), why: `letter ${hint.letter}` };
}

// ---------- a thin sign, drawn anew from its lines ----------
// One figure of thin lines in one color: its lines two squares wide, the eyes where lines meet. The smallest size at which it
// stays one piece with all its loops; where none does, the sign isn't used as a body.
// An open squiggle is no body, and a plain ring says little: only a figure with a loop and lines that meet is a clear one.
function lineWay(subject, hint) {
  const [x0, y0, x1, y1] = subject.box, dim = Math.max(x1 - x0 + 1, y1 - y0 + 1);
  if (subject.colors > 1 || subject.parts > 1 || subject.cut || subject.thick > dim * 0.15) return null;
  let got = null, long = 0; const lines = middleLines(subject.mask, subject.w, subject.h);
  for (long = 10; long <= 18 && !got?.whole; long++) got = lineFigure(subject.mask, subject.w, subject.h, long, lines);
  if (!got?.whole || Math.max(got.W, got.H) > 20) return null;
  const { W, H, cells } = got, grid = range(H).map(r => range(W).map(c => (cells[r * W + c] ? subject.main : 0))), meet = got.meets[0], found = eyesFor(grid, { near: meet ? [meet[0] + 1, meet[1]] : null, one: hint.eyes === 'one' });
  if (!found) return null;
  const body = subject.lab[subject.main], limbs = limbsFor(grid, body, { arms: 'none', legs: hint.legs });
  return { way: 'sign', build: limbs.legs.cols ? 'lines-legs' : 'lines', clear: !got.loops ? 0.36 : got.meets.length ? 0.72 : 0.45, drawing: drawingOf(grid, subject.lab, eyeDesign(found, body), limbs, { shade: false }), drawn: { grid, lab: subject.lab, found, under: body, main: subject.main }, why: `lines ${long - 1}` };
}

// ---------- a creature of the app's colors alone ----------
// What the icon is like picks its build: a spiky sign gives spikes, a wide one a long body on four legs with a tail, a high
// one a tall body with a feeler, anything else round with ears. Its front has the icon's second color, its back the third.
// own: the builds this icon has already (never again); avoid: those a neighbor has (not where there is another).
function creatureWay(seen, subject, name, avoid, salt = '', own = []) {
  const tile = seen.as === 'tile' && seen.bg ? held(clean(seen.bg)) : null, sign = subject.box ? subject.lab[subject.takes ? 2 : subject.main] : null;
  const body = tile && !pale(tile) ? tile : sign && !pale(sign) ? sign : SLATE, others = [sign, ...seen.colors.map(c => clean(c.lab))].filter(c => c && unlike(c, body) > 0.14);
  const second = others[0] ?? (body[0] > 0.75 ? toned(body, -0.25) : [1, 0, 0]), plain = chroma(body) < 0.05 && chroma(second) < 0.05, accent = plain && seen.accent ? seen.accent : null, third = accent ?? others.find(c => unlike(c, second) > 0.14) ?? null;
  const [x0, y0, x1, y1] = subject.box ?? [0, 0, 1, 1], ratio = (x1 - x0 + 1) / (y1 - y0 + 1), spiky = subject.box && subject.solid < 0.6 && !subject.cut;
  const order = [spiky ? 'spiky' : ratio > 1.35 ? 'long' : ratio < 0.75 ? 'tall' : 'eared', 'eared', 'spiky', 'tall', 'long'], free = order.filter(k => !own.includes(k)), liked = free.filter(k => !avoid.includes(k)), rest = liked.length ? liked : free, kind = salt ? rest[1 + Math.floor(chance(name, salt) * (rest.length - 1))] ?? rest[0] ?? order[0] : rest[0] ?? order[0];
  const lab = [null, body, second, third ?? toned(body, body[0] > 0.5 ? -0.14 : 0.14)], row = (W, at) => range(W).map(c => (at.includes(c) ? 1 : 0)); let grid, eyes, legs = 'auto', arms = 'none';
  // The front: a round patch in the lower middle. The back: the top rows.
  const front = (g, r0, r1, c0, c1) => { for (let r = r0; r <= r1; r++) for (let c = c0 + (r === r0 || r === r1 ? 1 : 0); c <= c1 - (r === r0 || r === r1 ? 1 : 0); c++) if (g[r]?.[c]) g[r][c] = 2; };
  const back = (g, rows) => { if (third) for (const r of rows) g[r] = g[r].map(v => (v ? 3 : 0)); };
  if (kind === 'spiky') { const W = 11, body = rounded(W, 9, 3); back(body, [0]); grid = [row(W, [2, 5, 8]).map(v => v * (third ? 3 : 1)), row(W, [1, 2, 3, 4, 5, 6, 7, 8, 9]).map((v, c) => (v && c % 3 === 0 ? 0 : v) * (third ? 3 : 1)), ...body]; front(grid, 6, 9, 2, 8); eyes = [[3, 4], [7, 4]]; }
  else if (kind === 'long') { const W = 13, body = rounded(W, 7, 2, 1), leg = row(W + 2, [1, 2, 4, 5, 8, 9, 11, 12]); back(body, [0, 1]); grid = [...body.map((r, k) => [...r, k === 2 || k === 3 ? 1 : 0, k === 1 || k === 2 ? 1 : 0]), leg, leg]; front(grid, 4, 6, 3, 9); eyes = [[2, 2], [6, 2]]; legs = 'none'; }
  else if (kind === 'tall') { const W = 8, body = rounded(W, 12, 3); back(body, [0, 1]); grid = [row(W, [4]).map(v => v * 2), row(W, [4]), ...body]; front(grid, 8, 12, 1, 6); eyes = [[2, 5], [5, 5]]; arms = 'yes'; }
  else { const W = 11, body = rounded(W, 10, 4, 3); grid = [row(W, [1, 9]), row(W, [1, 2, 8, 9]), ...body]; grid[1][1] = grid[1][9] = accent ? 3 : 2; front(grid, 7, 10, 2, 8); if (third) for (const c of [1, 9]) grid[6][c] = 3; eyes = [[3, 4], [7, 4]]; arms = 'yes'; }
  const dark = darkOf(lab[grid[eyes[0][1]][eyes[0][0]]] ?? body), limbs = limbsFor(grid, body, { arms, legs });
  return { way: 'build', build: kind, clear: salt ? 0.42 : 0.5, drawing: drawingOf(grid, lab, { style: 'bead', w: 1, h: 2, iris: dark, white: dark, at: eyes }, limbs), why: `creature ${kind}` };
}

// A gray that is neither light nor dark holds no outline on a light page and looks like a tool: it gets darker, with light eyes.
const held = lab => (chroma(lab) < 0.03 && lab[0] > 0.5 && lab[0] < 0.86 ? [lab[0] * 0.62, 0.002, -0.018] : lab), SLATE = [0.42, 0.004, -0.02];

// Never a white blob on a white page: a drawing that is nearly all pale is none. One that is flat, thin or tiny is a poor first.
function fit(one) {
  const { art, palette } = one.drawing, labs = Object.fromEntries(Object.entries(palette).map(([ch, c]) => [ch, toLab(c)])); let n = 0, light = 0;
  for (const row of art) for (const ch of row) if (ch !== '.') { n++; if (pale(labs[ch])) light++; }
  const H = art.length, W = art[0].length, slight = H < 6 || W < 5 || (W <= 6 && H >= 2 * W) || (H <= 6 && W >= 2.5 * H);
  return light > n * 0.7 ? null : slight ? { ...one, clear: one.clear - 0.3 } : one;
}

// The tile itself (tile.js), its colors as numbers.
function tileWay(seen, subject) {
  const { grid: colors, eyes, legs, arms } = tileDrawing(seen), lab = [null], known = new Map([[null, 0]]);
  const grid = colors.map(row => row.map(c => { if (!known.has(c)) known.set(c, lab.push(toLab(c)) - 1); return known.get(c); }));
  return { way: 'tile', build: 'tile', clear: subject.cut ? 0.8 : chroma(seen.bg) < 0.03 ? 0.44 : 0.5, drawing: drawingOf(grid, lab, eyes, { legs, arms }), why: 'tile' };
}

// ---------- all three ----------
const ABOUT = 0.1;                                             // two that are no further apart than this are about as clear
// Each way is tried by itself: where one fails, the others are still there.
export function charactersFrom(seen, { name = 'Icon', hint = {}, avoid = [], failed = () => {} } = {}) {
  const tried = way => { try { return way(); } catch (error) { failed(error); return null; } };
  const subject = tried(() => { const s = subjectOf(seen, hint); return { ...s, lab: s.lab.map(c => c && held(c)) }; }) ?? { box: null };
  const found = [], took = new Set(avoid), mine = [], add = way => { const one = tried(() => { const made = way(); return made && fit(made); }); if (one) { found.push(one); took.add(one.build); mine.push(one.build); } };
  const ofSign = way => (subject.box ? tried(way) : null), small = hint.plain ? null : ofSign(() => smallSign(subject)), thick = ofSign(() => signWay(subject, hint)), lines = hint.unclear ? null : ofSign(() => lineWay(subject, hint));
  const sign = lines && (!thick || thick.clear < lines.clear) ? lines : thick, good = sign && sign.clear >= 0.4;
  if (good) add(() => sign);
  // Its second: a small creature with the sign on its front where the sign is clear that small, else the same sign in another
  // build (a big head on a small body, on four legs).
  if (small) add(() => buildWay(seen, subject, name, hint, [...took], small));
  else if (good) add(() => ['head', 'four'].filter(k => !took.has(k)).map(k => otherBuild(sign, k)).find(Boolean));
  // The tile is the character where what is on it runs into its edge (a face, a picture), where a hint says so, and where
  // the sign can't be a body.
  if (seen.as === 'tile' && seen.ground && (subject.cut || hint.first === 'tile' || !good)) add(() => tileWay(seen, subject));
  if (hint.letter) add(() => letterWay(seen, subject, hint));
  add(() => creatureWay(seen, subject, name, [...took], '', mine));
  for (const salt of ['2', '3']) if (found.length < 3) add(() => creatureWay(seen, subject, name, [...took], salt, mine));
  // The clearest first, but what a hint shows first before all, and a build to avoid behind another that is about as clear.
  const rank = f => (f.way === hint.first || f.build === hint.first ? 2 : 0) + f.clear - (avoid.includes(f.build) ? ABOUT : 0);
  return found.sort((a, b) => rank(b) - rank(a)).map(({ drawn, ...one }) => one);
}
