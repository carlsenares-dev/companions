// Painted Easter eggs, the Easter Bunny's (egghunt.js, paintegg.js, eggroll.js, eggbasket.js): an
// egg 5 of its pixels wide and 6 tall, painted in pastel colors in a pattern of its own (stripes,
// dots, a zigzag, two halves, a band, a rainbow) or, rarely, golden with a shine sweeping over it.
// An egg can lie on a surface for a while (hidden in a tuft of grass for an egg hunt, or set down
// after it's painted), glinting now and then, and now and then a chick hatches out of one. Not an
// ability itself.
//
// Eggs are drawn from (x, y), the middle of the egg's bottom, in literal colors (they keep their
// own colors whatever the bunny wears).

import { clockNow } from '../clock.js';
import { env, rand, pick, chance, hash, clamp } from '../core.js';
import { mixHex } from '../color.js';
import { props } from '../stage.js';
import { cast } from '../companion.js';
import { visibleOn } from '../world.js';
import { blit, sprite } from '../pixels.js';
import { NOTES } from '../props.js';
import { drawTurned } from './weapons.js';
import * as fx from '../particles.js';

// The egg's cells, rows from its top (-6) down to its bottom (-1), columns -2..2.
const ROWS = [[-1, 1], [-2, 2], [-2, 2], [-2, 2], [-2, 2], [-1, 1]];
const CELLS = ROWS.flatMap(([a, b], i) => Array.from({ length: b - a + 1 }, (_, k) => [a + k, i - 6]));
const RANK = new Map([...CELLS].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map((cell, i) => [cell, i]));   // painted from the bottom up

// Pastel paints, and the patterns an egg is painted in: each cell's paint, its base (A), its
// accent (B) or white (W). The rainbow egg has a band of its own on every row.
const PAINTS = ['#F7A8C8', '#8FD0F5', '#9BE5BE', '#FFE27A', '#C7A6F0', '#FFBE98'];
const RAINBOW = ['#F26D6D', '#F7A54A', '#F7DA4A', '#7ACB6A', '#6AAEF0', '#A982E8'];
export const GOLD = ['#FFF2B0', '#F2C440', '#C98F1A'];   // light, middle, dark
const PATTERNS = {
  stripes: (c, r) => (r === -5 || r === -3 ? 'B' : 'A'),
  dots: (c, r) => (((c + 7) * 3 + r * 2) % 5 === 0 ? 'B' : 'A'),
  zigzag: (c, r) => ((r === -4 && (c + 2) % 2 === 0) || (r === -3 && (c + 2) % 2 === 1) ? 'B' : 'A'),
  halves: (c, r) => (r < -3 || (r === -3 && (c + 2) % 2 === 0) ? 'A' : 'B'),
  band: (c, r) => (r === -4 || r === -3 ? ((c + r) % 2 ? 'B' : 'W') : 'A'),
  rainbow: (c, r) => RAINBOW[r + 6],
};

// A new egg's look: a pattern in two paints, now and then a rainbow egg, rarely a golden one.
export function eggLook({ golden = 1 / 14 } = {}) {
  if (chance(golden)) return { pattern: 'golden' };
  const pattern = chance(0.14) ? 'rainbow' : pick(['stripes', 'dots', 'zigzag', 'halves', 'band']);
  const A = pick(PAINTS), B = pick([...PAINTS.filter(p => p !== A), '#FFFFFF']);
  return { pattern, A, B };
}

// The egg's color at a cell: its paint, a little lighter at its top left and darker at its right
// and bottom, so it looks round. A golden one has a shine sweeping over it.
function cellColor(look, c, r, now) {
  let base = GOLD[1];
  if (look.pattern === 'golden') {
    const band = ((now % 2400) / 2400) * 16 - 5;
    if (Math.abs(c + r * 0.8 + 4 - band) < 0.8) return '#FFFBE6';
  } else {
    const k = PATTERNS[look.pattern](c, r);
    base = k === 'A' ? look.A : k === 'B' ? look.B : k === 'W' ? '#FFFFFF' : k;
  }
  if (c === -1 && r === -5) return mixHex(base, 1.45);
  if (c === 2 || r === -1) return mixHex(base, 0.86);
  return base;
}

// The egg's pixels, its bottom middle at (0, 0). painted (0 to 1): how much of it is painted yet,
// from the bottom up (an unpainted cell is plain white, shaded the same way).
export function eggPx(look, now = 0, painted = 1) {
  const n = Math.round(painted * CELLS.length);
  return CELLS.map(cell => {
    const [c, r] = cell;
    if (RANK.get(cell) >= n) return [c, r, c === 2 || r === -1 ? '#E3DBD1' : c === -1 && r === -5 ? '#FFFFFF' : '#F7F3EE'];
    return [c, r, cellColor(look, c, r, now)];
  });
}

// Draws an egg at (x, y) (its bottom middle): upright, turned `angle` around its middle, or
// `scale` times its size.
export function drawEgg(look, x, y, s, now, { angle = 0, painted = 1, scale = 1 } = {}) {
  const px = eggPx(look, now, painted);
  if (scale !== 1) {
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.scale(scale, scale);
    blit(px, -s / 2, 0, s, now, null);
    ctx.restore();
  } else if (Math.abs(angle) < 0.01) blit(px, x - s / 2, y, s, now, null);
  else drawTurned(px.map(([c, r, col]) => [c, r + 3, col]), x, y - 2.5 * s, s, angle, null, now);   // around its middle
}

// The colors of an egg's shell, for bits flying off it.
export const shellColors = look => (look.pattern === 'golden' ? GOLD : look.pattern === 'rainbow' ? RAINBOW : [look.A, look.B, '#FFFFFF']);

// Bits of painted shell flying from (x, y).
export function shellBits(look, x, y, s, n = 8) {
  const colors = shellColors(look);
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y, vx: rand(-14, 14) * s, vy: -rand(8, 18) * s, g: 70 * s,
      life: rand(380, 620), size: rand(0.45, 0.7), color: colors[i % colors.length], fade: 1 });
  }
}

// A golden egg's twinkle: gold sparks and a star.
export function goldSparkle(x, y, s) {
  fx.star(x, y, 520);
  fx.burst(x, y, s, GOLD, 6, 8, 0, 420);
}

// ---------- the chick ----------
// A fluffy yellow chick facing right, its feet at row 0, wearing the top of its shell (the egg's
// top two rows, `cap`) on its head.
const CHICK = sprite(`
.YYY.
YYKYo
YYYYY
yYYY.
.f.f.
`, { Y: '#FFE36A', y: '#F2C94C', K: '#2B2026', o: '#F59A3B', f: '#F59A3B' }, -2, -5);
function chickPx(look, dir, blink) {
  const cap = eggPx(look, 0).filter(([, r]) => r <= -5).map(([c, r, col]) => [c, r - 1, col]);
  const px = [...CHICK.map(([c, r, col]) => [c, r, blink && col === '#2B2026' ? '#F2C94C' : col]), ...cap];
  return dir < 0 ? px.map(([c, r, col]) => [-c, r, col]) : px;
}

// ---------- an egg lying on a surface ----------
// It stays on its surface when the window moves (not shown while that surface is gone), glints
// now and then (a golden one more often), and after `life` ms it fades away, or (`hatches`: how
// likely) a chick hatches out of it. It belongs to no one, so it lies there whatever the bunny does
// next. hidden: in a tuft of grass, waiting to be found (egghunt.js). Whoever finds it takes it up:
// egg.held is then where it is ({ x, y }, or a function giving that), and egg.scale how big.
// egg.painted (0 to 1): how much of it is painted yet (paintegg.js). by: the bunny that put it
// there; when it leaves the screen, its eggs fade away.
export function lyingEgg(ledge, x, look, s, { by = null, hidden = false, life = rand(150000, 240000), hatches = 0.3, painted = 1 } = {}) {
  const q = ledge.geom(), t0 = clockNow(), seed = Math.floor(rand(0, 9999));
  const egg = { kind: 'paintedEgg', look, hidden, ledge, dx: q ? x - q.x1 : 0, x, y: q ? q.y : 0, s, t0, until: t0 + life,
    hatchAt: null, held: null, scale: 1, alpha: 1, grass: hidden ? 1 : 0, painted, by, claimed: false, gone: false, away: chance(0.5) ? 1 : -1 };
  egg.owner = egg;
  egg.draw = now => {
    if (egg.held) {                                          // taken up by whoever found it
      const at = typeof egg.held === 'function' ? egg.held() : egg.held;
      if (at) drawEgg(look, at.x, at.y, s, now, { scale: egg.scale });
      return;
    }
    // Its time: its bunny gone (it fades), or its life over (it fades, or hatches), or the chick gone.
    if (by && !cast.includes(by) && now < egg.until) { egg.until = now; egg.decided = true; }
    if (now > egg.until && !egg.decided) { egg.decided = true; if (chance(hatches)) hatch(egg); }
    if (egg.hatchAt === null && now > egg.until) egg.alpha = 1 - (now - egg.until) / 800;
    if (egg.alpha <= 0 || (egg.hatchAt !== null && now - egg.hatchAt > HATCH)) { gone(egg); return; }
    // Not shown while its surface is gone, or a window is in front of it.
    if (!egg.ledge.geom()) return;
    if (!(now < egg.seenUntil)) { egg.shows = visibleOn(egg.ledge, egg.x, egg.y, s); egg.seenUntil = now + 500; }
    if (!egg.shows) return;
    if (egg.hatchAt !== null && now >= egg.hatchAt) { hatching(egg, now); return; }
    const ctx = env.ctx, keep = ctx.globalAlpha;
    ctx.globalAlpha = keep * egg.alpha;
    drawEgg(look, egg.x, egg.y, s, now, { painted: egg.painted });
    if (egg.grass > 0) drawGrass(egg.x, egg.y, s, egg.grass, seed);
    ctx.globalAlpha = keep;
    // A glint now and then, so it can be spotted.
    const golden = look.pattern === 'golden', k = Math.floor((now - t0) / (golden ? 1300 : 4200));
    if (k !== egg.glint && egg.glint !== undefined && hash(seed, k, 3) < (golden ? 0.9 : 0.5)) fx.star(egg.x + s, egg.y - 6 * s, 420);
    egg.glint = k;
  };
  props.add(egg);
  return egg;
}

function gone(egg) { egg.gone = true; props.delete(egg); }

// The eggs lying about now that are still to be found (hidden ones only, if asked): not hatching,
// not taken, on a surface that's there.
export const eggsLying = (hiddenOnly = false) => [...props].filter(p => p.kind === 'paintedEgg' && !p.gone && !p.held && p.hatchAt === null
  && !p.claimed && (!hiddenOnly || p.hidden) && p.ledge.geom() && p.shows !== false);

// A tuft of grass round the egg's bottom, `grown` of the way up: tall at its sides, low in front.
const BLADES = [[-3, 2], [-2, 3], [-1, 1], [0, 1], [1, 1], [2, 3], [3, 2]];
const GREENS = ['#6DBB4A', '#8FD86A', '#4E9A3A'];
export function drawGrass(x, y, s, grown, seed = 0) {
  const ctx = env.ctx, X = Math.round(x - s / 2), Y = Math.round(y);
  BLADES.forEach(([c, h], i) => {
    const n = Math.round((h + (Math.abs(c) > 1 && hash(seed, i, 1) < 0.3 ? 1 : 0)) * grown);
    for (let k = 1; k <= n; k++) {
      ctx.fillStyle = GREENS[(i + k) % 3];
      ctx.fillRect(X + c * s, Y - k * s, s, s);
    }
  });
}

// ---------- hatching ----------
// The egg rocks, faster and faster, a crack runs round it, and pop: the top of the shell flies up
// onto the head of a fluffy chick sitting in the bottom half. It blinks and peeps, then hops out
// and toddles off, and it and the empty shell fade. hatch(egg) starts it now; it takes HATCH ms.
export const HATCH = 4400;
const ROCK = 1100, SITS = 1800, TODDLE = 1500;
export function hatch(egg) { egg.hatchAt = clockNow(); egg.until = Infinity; egg.claimed = true; }

const CRACK = '#5A4A3E';
function hatching(egg, now) {
  const s = egg.s, look = egg.look, x = egg.x, y = egg.y, ctx = env.ctx, t = now - egg.hatchAt, dir = egg.away;
  if (t < ROCK) {                                            // rocking, cracking
    const k = t / ROCK, angle = Math.sin(t / (90 - 40 * k)) * 0.22 * Math.min(1, k * 2.5);
    drawEgg(look, x, y, s, now, { angle });
    const crack = [[-2, -4], [-1, -3], [0, -4], [1, -3], [2, -4]].slice(0, Math.max(0, Math.ceil((k - 0.45) * 10)));
    ctx.fillStyle = CRACK;
    for (const [c, r] of crack) ctx.fillRect(Math.round(x - s / 2) + c * s, Math.round(y) + r * s, s, s);
    if (egg.grass > 0) drawGrass(x, y, s, egg.grass);
    return;
  }
  if (!egg.popped) {                                         // pop!
    egg.popped = true;
    shellBits(look, x, y - 4 * s, s, 7);
    fx.star(x, y - 8 * s, 420);
  }
  const u = t - ROCK, out = clamp((u - SITS) / TODDLE, 0, 1);    // then off it toddles
  const hop = out > 0 ? Math.abs(Math.sin(out * Math.PI * 4)) * 2 : u < 260 ? Math.sin((u / 260) * Math.PI) * 4 : 0;
  ctx.save();
  ctx.globalAlpha *= 1 - clamp((out - 0.6) / 0.4, 0, 1);
  blit(chickPx(look, dir, u > 700 && u < 820), x + dir * out * 16 * s - s / 2, y - hop * s + (out > 0 ? 0 : 2 * s), s, now, null);
  ctx.restore();
  // The bottom of the shell with its jagged edge, in front of the chick until it hops out.
  const shell = eggPx(look, 0).filter(([, r]) => r >= -3);
  const edge = shell.filter(([c, r]) => r === -3 && c % 2 === 0).map(([c, , col]) => [c, -4, col]);
  ctx.save();
  ctx.globalAlpha *= 1 - clamp((out - 0.3) / 0.5, 0, 1);
  blit([...shell, ...edge], x - s / 2, y, s, now, null);
  ctx.restore();
  if (u > 900 && !egg.peeped) {                              // a peep
    egg.peeped = true;
    const art = pick(NOTES).map(([c, r]) => [c, r, '#F59A3B']);
    fx.emit({ kind: 'sprite', art, x: x + dir * 3 * s, y: y - 10 * s, vx: dir * 2 * s, vy: -6 * s, life: 800, scale: Math.max(1, Math.round(s * 0.45)) });
  }
}
