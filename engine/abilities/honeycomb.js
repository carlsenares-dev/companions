// Wild honey, for Hannah the honeyguide: a hollow stump with a bees' nest in it (her find:
// leadtohoney.js), a piece of its comb that gets smaller with every bite, a crumb of wax, and a blob
// of honey that splats into a puddle (wrongway.js). Not an ability itself.

import { clockNow } from '../clock.js';
import { rand, pick, animate, easeOut, lerp } from '../core.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

export const HONEY = { H: '#FFE58A', Y: '#F5BC2F', y: '#D9921A' };
export const WAX = '#FFF0B8';

// The stump, its (0, 0) at the middle of its foot: a light ring of wood on top, and the comb with its
// cells in the hollow, honey running out over the edge.
const STUMP = [
  '...rrRrrRrr...',
  '..tRrrRRrrRt..',
  '..tTtttttTTt..',
  '..TTDDDDDtTT..',
  '..tDHYyHYDTT..',
  '..TDYyHYyDTt..',
  '..TDyHYyHDTT..',
  '..TTDYyHDTTT..',
  '..tTTDYDTTtT..',
  '..TTTTYTTTTT..',
  '.TTtTTHTTTtTT.',
  'TT.TTtTTTT.TTT',
];
export const STUMP_W = STUMP[0].length, STUMP_H = STUMP.length;
const BARK = { r: '#D8B07A', R: '#B98A55', t: '#6B4730', T: '#855A3C', D: '#3A2418' };
const STUMP_PX = sprite(STUMP.join('\n'), { ...BARK, ...HONEY }, -STUMP_W / 2, -STUMP_H);
// The same with the piece of comb taken out of it.
const TAKEN_PX = sprite(STUMP.map((row, r) => (r >= 4 && r <= 7 ? row.replace(/[HYy]/g, 'D') : row)).join('\n'), { ...BARK, ...HONEY }, -STUMP_W / 2, -STUMP_H);

// Two of the bees that live there, round and round it, their wings a blur.
function drawBees(nest, now) {
  const s = nest.s;
  for (let k = 0; k < 2; k++) {
    const a = now / (620 + 170 * k) + k * 2.6, x = nest.x + Math.cos(a) * (9 + 2 * k) * s, y = nest.y - (8 + 3 * k) * s + Math.sin(a * 1.7) * 4 * s;
    const dir = -Math.sin(a) > 0 ? 1 : -1, wing = Math.floor(now / 60) % 2;
    blit([[0, 0, '#F5BC2F'], [-dir, 0, '#3A2A20'], [-2 * dir, 0, '#F5BC2F'], [-dir, wing ? -1 : -2, '#DCEFFA']], x, y, s, now, null);
  }
}

// A nest on `ledge` at screen x, `reveal` (0..1) of it out of the ground. taken: its comb is gone.
export function nestProp(me, ledge, x) {
  const q = ledge.geom(), nest = { kind: 'nest', owner: me, ledge, dx: x - q.x1, x, y: q.y, s: me.s, reveal: 0, bees: true, taken: false, alpha: 1 };
  nest.draw = now => {
    const down = Math.round((1 - nest.reveal) * STUMP_H);
    blit((nest.taken ? TAKEN_PX : STUMP_PX).filter(([, r]) => r + down < 0).map(([c, r, t]) => [c, r + down, t]), nest.x, nest.y, nest.s, now, null);
  };
  nest.drawFront = now => { if (nest.bees && nest.reveal >= 1) drawBees(nest, now); };
  props.add(nest);
  return nest;
}

// A piece of comb, its cells in rows, (0, 0) at its middle: `left` of its 4 bites are still there.
const COMB = sprite(`
.HYHY.
YyHyHY
HYyYyH
YHYHyY
.yYyY.
`, HONEY, -3, -2);
export function combProp(me, at) {
  const comb = { kind: 'comb', owner: me, at, left: 4, alpha: 1 };
  comb.drawFront = now => {
    const q = comb.at();
    // Eaten from the side it's held up to (q.dir: the way the one eating it faces).
    if (q) blit(COMB.filter(([c]) => (q.dir > 0 ? c : -1 - c) >= -3 + Math.round((4 - comb.left) * 1.5)), q.x, q.y, q.s, now, null);
  };
  props.add(comb);
  return comb;
}

// Drops of honey falling from q.
export function drips(q, s, n = 2) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y, vx: rand(-2, 2) * s, vy: rand(0, 3) * s, g: 70 * s,
      life: rand(380, 560), size: rand(0.45, 0.7), color: pick([HONEY.Y, HONEY.y]), fade: 1 });
  }
}
// Crumbs of it when someone takes a bite at q.
export const crumbs = (q, s) => fx.burst(q.x, q.y, s, [HONEY.Y, HONEY.H, HONEY.y], 4, 5, 60, 360);

// A small thing (one pixel and its shine: a drop, a crumb of wax) flying from a to b() over ms, `up` high.
export async function tossTo(g, a, b, ms, color = WAX, up = 6) {
  const me = g.me, s = me.s, bit = { kind: 'crumb', owner: me, x: a.x, y: a.y, alpha: 1 };
  bit.drawFront = now => blit([[0, 0, color], [1, 0, color], [0, -1, '#FFFBE8'], [1, -1, color]], bit.x - s, bit.y, s, now, null);
  props.add(bit);
  try {
    await animate(ms, g, t => { const q = b(); bit.x = lerp(a.x, q.x, t); bit.y = lerp(a.y, q.y, t) - 4 * up * s * t * (1 - t); });
  } finally { props.delete(bit); }
}

// A puddle of honey on the ground at `at()` (read every frame), `spread` (0..1) of its full width: it
// lies flat, one row and a little hump, with a shine that wanders.
export const PUDDLE_W = 13;
export function puddleProp(me, at) {
  const puddle = { kind: 'honeypuddle', owner: me, spread: 0, alpha: 1 };
  puddle.drawFront = now => {
    const q = at(), half = Math.round(puddle.spread * PUDDLE_W / 2), px = [], shine = Math.round(Math.sin(now / 700) * half * 0.5);
    for (let c = -half; c <= half; c++) {
      px.push([c, -1, Math.abs(c) === half ? HONEY.y : HONEY.Y]);
      if (Math.abs(c) < half - 2) px.push([c, -2, c === shine || c === shine + 1 ? HONEY.H : HONEY.Y]);
    }
    if (half > 0) blit(px, q.x, q.y, me.s, now, null);
  };
  props.add(puddle);
  return puddle;
}

// It grows out of the ground, or goes back into it.
export async function grow(g, nest, up = true) {
  fx.burst(nest.x, nest.y, nest.s, ['#D8CFC2', '#B98A55', '#855A3C'], 8, 6, 20, 380);
  nest.bees = up;
  await animate(up ? 420 : 340, g, t => { nest.reveal = up ? easeOut(t) : 1 - t; });
  if (up) nest.beesAt = clockNow();
  else props.delete(nest);
}
