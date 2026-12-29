// What two player skins have with them when it's about their beds, as it looks: the bed, what they build round it, the dynamite, the
// tools, the fire ball, the bottles, the golden pear, cracks, flames, and what is left of a block and of a bed. It only draws: nothing here
// moves by itself, decides anything or belongs to anybody. (What a cover is and does: playercover.js.)
//
// All of it is on one grid, its maker's pixels: a block is a square of BLOCK of them, and somebody of 16 pixels stands beside it a
// little less than two blocks high. A bed is two blocks long and a good half of one high. Cloth is in its owner's own colors
// (ownColor in playerblocks.js), everything else in the colors of what it is.
//
// (x, y) is always a point on screen: the middle of the lower edge of what stands on the ground, the hand of what is held. `s` is so many
// screen pixels to one of its own.

import { env, clamp, hash } from '../core.js';
import { clockNow } from '../clock.js';
import { blendHex, toLab, fromLab } from '../color.js';
import { ownColor } from './playerblocks.js';
import { BED, BLOCK } from './playercover.js';
import { paint, WOOD, TAU } from './playersewing.js';

// ---------- drawing ----------
// Rows of letters, each a color of `colors` ('.' and ' ': nothing), from (left, top) on. Squares of one color beside each other are one box.
// more: so much each reaches under the next one, for what is drawn turned.
function put(box, rows, colors, left = 0, top = 0, more = 0) {
  // (A veil needs its cloth under it.)
  if (colors.b && [colors.l, colors.t].some(c => c?.startsWith('rgba'))) put(box, rows.map(row => row.replace(/[lLdDt]/g, 'b')), { b: colors.b }, left, top, more);
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length;) {
      const ch = row[c], from = c;
      while (c < row.length && row[c] === ch) c++;
      if (colors[ch]) box(left + from, top + r, c - from + more, 1 + more, colors[ch]);
    }
  });
}
const flipped = rows => rows.map(row => [...row].reverse().join(''));
// A cloth's own color and what light makes of it: l lighter, d darker, D its seams. One that shimmers gets a veil instead.
const toned = new Map();
export function tones(cloth) {
  if (cloth[0] !== '#') return { b: cloth, l: 'rgba(255,255,255,0.26)', d: 'rgba(0,0,0,0.2)', D: 'rgba(0,0,0,0.4)', T: 'rgba(255,255,255,0.5)' };
  if (!toned.has(cloth)) {
    if (toned.size > 200) toned.clear();
    const [L, A, B] = toLab(cloth), at = (l, k = 1) => fromLab([clamp(l, 0, 1), A * k, B * k]), dark = L < 0.42;
    toned.set(cloth, dark ? { b: at(L + 0.07), l: at(L + 0.15), d: at(L), D: at(L - 0.08), T: at(L + 0.24) } : { b: cloth, l: at(L + 0.07, 0.97), d: at(L - 0.07), D: at(L - 0.16, 0.9), T: at(L + 0.15, 0.85) });
  }
  return toned.get(cloth);
}

// ---------- the blocks ----------
// Each has one drawing or more (they take turns by n), and its colors.
//   wool       knitted in its owner's color: stitches in columns, its corners soft
//   planks     three boards, a nail at each end of them
//   stone      pale hewn limestone, and now and then somebody from the sea is in it
//   glass      a thick pane, its edges green as a bottle's
//   obsidian   black volcanic glass, broken to a shell's shape, violet where the light goes along it
const KINDS = {
  wool: { soft: true, art: [[
    'lllllllll',
    'lbllbllbd',
    'blbblbbld',
    'bdbbdbbdd',
    'lbllbllbd',
    'blbblbbld',
    'bdbbdbbdd',
    'bbbbbbbbd',
    'DDDDDDDDD',
  ]] },
  planks: { colors: { l: '#DDB077', b: '#C48F55', d: '#A9743F', D: '#744A25', n: '#4B3524' }, art: [[
    'llDllDlll',
    'lnDlbDbnd',
    'lbDldDbbd',
    'lbDlbDbbd',
    'ldDlbDdbd',
    'lbDbbDbbd',
    'lbDlbDbdd',
    'lnDldDbnd',
    'ddDddDddd',
  ]] },
  stone: { colors: { l: '#FBF4D8', b: '#EADFB6', d: '#D2C393', D: '#A6956A' }, art: [[
    'lllllllll', 'llbbbbbld', 'lbbDbbbbd', 'lbbbbblbd', 'lbbbbDbbd', 'lbDlbbbbd', 'lbbbbbbbd', 'lbbbDbddd', 'dDDDDDDDD',
  ], [
    'lllllllll', 'lbbbbDbbd', 'lbdbbbbbd', 'lbbbbbdbd', 'lDbblbbbd', 'lbbbbbbbd', 'lbbbbDbld', 'lbdbbbbdd', 'dDDDDDDDD',
  ], [
    'lllllllll', 'lbbbbbbdd', 'lbbbDbbbd', 'lDbbbbbbd', 'lbbbbbdbd', 'lbbdbbbbd', 'lbbbbbDbd', 'lbDbbbbdd', 'dDDDDDDDD',
  ], [
    'lllllllll', 'lbbdDDbbd', 'lbDbbbDbd', 'lDbdDbDbd', 'lDbDbdDbd', 'lDbdDDbbd', 'lbDbbbdbd', 'lbbDDDbdd', 'dDDDDDDDD',
  ]] },
  glass: { clear: true, colors: { f: 'rgba(150,215,230,0.22)', m: 'rgba(150,215,230,0.55)', e: 'rgba(214,244,250,0.95)', d: 'rgba(92,158,178,0.95)', w: 'rgba(255,255,255,0.8)' }, art: [[
    'eeeeeeeee',
    'ewwwfffmd',
    'ewwfffffd',
    'ewffffffd',
    'effffffwd',
    'efffffwwd',
    'effffwwfd',
    'emffwwfmd',
    'ddddddddd',
  ]] },
  obsidian: { colors: { k: '#120D1A', b: '#1E162C', d: '#33244F', l: '#5A3F92', w: '#B79BF2' }, art: [[
    'wllddbbkk', 'llddbbkkb', 'lddbkkkbd', 'dbbkkkbdl', 'bkkkkbdlw', 'kkkwbdllk', 'kkwlddkkk', 'kwllbkkkb', 'llbkkkkbb',
  ], [
    'bbkkkbdll', 'bkkkbdllw', 'kkwbbdlkk', 'kwldbkkkk', 'wlldbkkbb', 'lldbkkbdd', 'ddbkkbdlk', 'bbkkwdlkk', 'kkkwllbkk',
  ]] },
};
// What flies off each as it is worked on. (Wool: its own color.)
export const CHIPS = { planks: ['#DDB077', '#A9743F'], stone: ['#FBF4D8', '#D2C393'], glass: ['#D6F4FA', '#96D7E6'], obsidian: ['#5A3F92', '#B79BF2'] };
const SHELL = 0;                 // of so many stones (19) this one has the shell in it

// How a block goes that is worked on, in four steps: each digit is there from that step on. Stone and obsidian crack, planks are cut
// into and splinter, a pane gets a star, and wool is cut open, its threads hanging out. [what is dark, what is light]; in what is black the cracks shine.
const WEAR = {
  wool: [['....1....', '....1....', '....12...', '....22...', '...23....', '...33..4.', '..33..4..', '...434...', '....4....'],
    ['...1.....', '.....1...', '...1..2..', '...2..2..', '..2..3...', '..3...3..', '.4..3....', '..4..4...', '...4.....']],
  planks: [['.........', '......3..', '....223..', '..2111...', '.1111..4.', '.21..344.', '...3444..', '.34......', '.........'],
    ['.........', '.....33..', '..2222.3.', '.2...22..', '2....2.4.', '..223....', '.23.....4', '..4.444..', '.........']],
  hard: [['....4....', '4..3....4', '.3.2..3..', '..21.2...', '...111...', '..1.2.2..', '.2...3.33', '3....3...', '4...4....'],
    ['.........', '....3....', '....2..3.', '....2....', '.........', '...1.2...', '..2...3..', '......3..', '.....4...']],
  obsidian: [['....3....', '...3....4', '...2...4.', '..21..3..', '...1.2...', '...112...', '..2...3..', '.3....33.', '4.......4'], []],
  glass: [['4..3...4.', '.3.2..3..', '..21.2..4', '33.11....', '...1.1122', '.2.11..3.', '2..2.1...', '..3..2.4.', '.4...3...'], []],
};
const WORN = { wool: [null, 'l'], planks: ['#4A2C14', '#F6DDAE'], stone: ['#6B5C3B', '#FFFDF0'], obsidian: ['#D3BEFF', null], glass: ['#5FA3B8', null] };

// One block, its lower left corner at (x, y). of: one of KINDS; who: whose color the wool has; n: the how manyeth; dim: so dark it is back there (0 to 1);
// worn: how far it has been worked on (0 to 1); round: which corners of its wool lie open and are soft (upper left, upper right, lower right, lower left).
export function drawBaseBlock(who, x, y, s, { of = 'wool', n = 0, dim = 0, worn = 0, cloth = null, round = [true, true, true, true] } = {}) {
  const kind = KINDS[of], { art } = kind, colors = kind.colors ?? tones(cloth ?? ownColor(who, 'main', n));
  const rows = art[of === 'stone' ? (n % 19 === SHELL ? 3 : n % 3) : n % art.length], { ctx } = env, B = BLOCK, at = [[0, -B], [B - 1, -B], [B - 1, -1], [0, -1]];
  paint(Math.round(x), Math.round(y), 0, s, box => {
    if (kind.soft) {
      ctx.beginPath(); ctx.rect(0, -B * s, B * s, B * s);
      at.forEach(([l, t], i) => { if (round[i]) ctx.rect(l * s, t * s, s, s); });
      ctx.clip('evenodd');
      box(0, -B, B, B, colors.b);
    }
    put(box, rows, colors, 0, -B);
    if (worn > 0) {
      const [dark, light] = WEAR[of] ?? WEAR.hard, [a, b] = WORN[of], step = Math.ceil(clamp(worn, 0, 1) * 4);
      const only = (map, color) => put(box, map.map(row => row.replace(/\d/g, d => (d <= step ? '#' : '.'))), { '#': color }, 0, -B);
      if (b) only(light, colors[b] ?? b);
      only(dark, a ?? 'rgba(10,6,14,0.72)');
    }
    if (dim) box(0, -B, B, B, `rgba(10,8,20,${dim})`);
  });
}

// ---------- the bed ----------
// From its long side: a low frame on short feet, a pillow at one end, and a blanket in its owner's color that hangs down over the frame,
// turned down where the pillow is. Two blocks long; the pillow is the highest there is of it.
const BED_ART = [
  '.ppppp............',
  'pppppqhLllllllllL.',
  'pppqqqhLbbbbbbbbbl',
  'mmmmmmhLbtbbtbbtbb',
  'ooooooHdbddbddbddb',
  'O.OOOOOOOOOOOOOO.O',
];
const NIGHT = '#0A0814', LINEN = { p: '#FFFFFF', q: '#D9D6E2', m: '#F1EBDD', h: '#FFF6E2', H: '#D8CBB0' }, FRAME = { o: '#B98A5C', O: '#7A5331' };
function bedColors(who, cloth, dim = 0) {
  const c = tones(cloth ?? ownColor(who, 'main')), colors = { ...LINEN, ...FRAME, ...c, L: c.l, t: ownColor(who, 'bright') };
  return dim ? Object.fromEntries(Object.entries(colors).map(([k, q]) => [k, q[0] === '#' ? blendHex(q, NIGHT, dim) : q])) : colors;
}
// dir: 1 the pillow is on its left, -1 on its right.
export function drawLongBed(who, x, y, s, { dir = 1, dim = 0, cloth = null } = {}) {
  paint(Math.round(x), Math.round(y), 0, s, box => put(box, dir > 0 ? BED_ART : flipped(BED_ART), bedColors(who, cloth, dim), -BLOCK, -BED.high));
}

// ---------- the cover round it ----------
// A cover (makeCover in playercover.js) and the bed in it, the middle of the bed at x: what is there now, how far it's worked on, and what burns. bed: what is
// drawn in the bed's place, null for nothing. A block that has just come pops up, a little too large for a moment. One sees a little of the top of
// everything: a block's front is a square, and so much of its upper side (TOP) shows over it.
const DIMS = { 2: 0, 1: 0.04, 0: 0.09, '-1': 0.46, '-2': 0.56 }, TOP = 2, NONE = -9, POPS = 170, HOLE = 0.34, DEEP = 0.9;
const TOPS = { planks: '#EBC894', stone: '#FFFCEC', obsidian: '#6A4CA8', glass: 'rgba(226,248,252,0.75)' };
export function drawCover(who, x, y, s, cover, { dir = 1, cloth = null, bed = drawLongBed, now = clockNow() } = {}) {
  const X = Math.round(x), left = at => X + (at - 1) * BLOCK * s, low = up => Math.round(y) - up * BLOCK * s, key = (at, up) => `${at}:${up}`;
  const pops = b => clamp((now - b.since) / POPS, 0, 1), here = cover.blocks.filter(b => b.there), list = here.filter(b => pops(b) === 1);
  // The nearest one at each place: of all, and of those one can't see through. (What still pops up covers nothing yet.)
  const any = new Map(), solid = new Map(), further = (map, b) => map.set(key(b.at, b.up), Math.max(map.get(key(b.at, b.up)) ?? NONE, b.near));
  for (const b of list) { further(any, b); if (b.of !== 'glass') further(solid, b); }
  const near = (map, at, up) => map.get(key(at, up)) ?? NONE, veil = k => `rgba(8,6,16,${k})`;
  // How many blocks have been taken out in front of one. What one sees behind the bed through a hole is darker than any wool there is, so that one sees from
  // afar where it is open, and the bed in there; where there is still something in front of the bed it is only a dent.
  const inside = b => cover.blocks.filter(o => !o.there && o.since > -Infinity && o.at === b.at && o.up === b.up && o.near > b.near).length, dimOf = b => (b.near < 0 && inside(b) ? DEEP : Math.min(b.of === 'wool' ? 0.76 : 0.6, (DIMS[b.near] ?? 0) + HOLE * (b.of === 'wool' ? 1.6 : 1) * inside(b)));
  const draw = b => {
    const u = near(any, b.at, b.up + 1) > NONE, d = b.up === 0 || near(any, b.at, b.up - 1) > NONE, l = near(any, b.at - 1, b.up) > NONE, r = near(any, b.at + 1, b.up) > NONE;
    drawBaseBlock(who, left(b.at), low(b.up), s, { of: b.of, n: b.n, worn: cover.worn(b), cloth, dim: dimOf(b), round: [!u && !l, !u && !r, !d && !r, !d && !l] });
  };
  // (From half its size, past it, and back.)
  const popping = b => {
    const t = pops(b), size = 0.5 + 0.5 * t + 0.32 * Math.sin(Math.PI * t) * t, { ctx } = env;
    ctx.save(); ctx.translate(left(b.at) + BLOCK * s / 2, low(b.up)); ctx.scale(size, size);
    try { drawBaseBlock(who, -BLOCK * s / 2, 0, s, { of: b.of, n: b.n, cloth, dim: DIMS[b.near] ?? 0 }); } finally { ctx.restore(); }
  };
  // What lies beside something that is nearer has its shadow.
  const shadow = (at, up, from) => paint(left(at), low(up), 0, s, box => {
    const by = (a, u) => clamp(near(solid, a, u) - from, 0, 2), l = by(at - 1, up), r = by(at + 1, up), t = by(at, up + 1), dark = i => veil(0.34 - 0.16 * i);
    for (let i = 0; i < l; i++) box(i, -BLOCK, 1, BLOCK, dark(i));
    for (let i = 0; i < r; i++) box(BLOCK - 1 - i, -BLOCK, 1, BLOCK, dark(i));
    for (let i = 0; i < t; i++) box(0, i - BLOCK, BLOCK, 1, dark(i));
  });
  const top = b => {
    const over = near(any, b.at, b.up + 1), open = over === NONE, l = open && near(any, b.at - 1, b.up) === NONE, r = open && near(any, b.at + 1, b.up) === NONE, soft = b.of === 'wool';
    if (over >= b.near) return;
    const { b: under, T } = soft ? tones(cloth ?? ownColor(who, 'main', b.n)) : {};
    paint(left(b.at), low(b.up), 0, s, box => {
      for (const color of soft ? [under, T] : [TOPS[b.of]]) box(soft && l ? 1 : 0, -BLOCK - TOP, BLOCK - (soft ? l + r : 0), TOP, color);
      if (!open) box(0, -BLOCK - TOP - 1, BLOCK, 1, veil(0.28));
    });
  };
  const order = here.sort((a, b) => a.near - b.near || a.up - b.up), hidden = b => near(solid, b.at, b.up) > b.near;
  const all = b => { if (pops(b) < 1) { popping(b); return; } draw(b); if (b.near >= 0 && b.of !== 'glass') shadow(b.at, b.up, b.near); };
  for (const b of order) if (b.near < 0 && !hidden(b)) all(b);
  bed?.(who, x, y, s, { dir, cloth, dim: [0, 1].some(at => near(any, at, 1) >= 0) ? 0.12 : 0 });
  for (const at of [0, 1]) if (near(solid, at, 0) < 1) shadow(at, 0, near(solid, at, 0) < 0 ? -1 : 0);
  for (const b of order) if (b.near >= 0 && !hidden(b)) all(b);
  for (const b of order) if (b.near >= 0 && !hidden(b) && pops(b) === 1) top(b);
  for (const b of order) if (b.burns > now && !hidden(b)) drawFlames(left(b.at), low(b.up), s, { now, lit: now - b.lit, left: b.burns - now, n: b.at * 5 + b.up * 3 + b.near });
}
// One tongue of fire, its foot's middle at (at, foot), so high and wide, its tip that far to the side: from the outside in, each one narrower and shorter, and
// toward its tip narrower still.
export function flameTongue(box, at, foot, high, wide, side) {
  for (const [color, w, h] of [[FIRE[3], 1, 1], [FIRE[2], 0.72, 0.78], [FIRE[1], 0.42, 0.5]]) {
    box(at - wide * w / 2, foot - high * h * 0.55, wide * w, high * h * 0.55, color);
    box(at - wide * w * 0.32 + side * 0.5, foot - high * h * 0.82, wide * w * 0.64, high * h * 0.32, color);
    box(at - wide * w * 0.15 + side, foot - high * h, wide * w * 0.3, high * h * 0.24, color);
  }
}
// A block that burns, its lower left corner at (x, y): the glow on it, and a few low tongues that stand on its upper edge and lick down its front.
// lit: ms since it caught fire, left: ms until it is out, n: which one it is, so that no two burn alike.
const TONGUES = [[1.6, 0.9, 0.6], [4.4, 1.25, 0.1], [7.3, 0.8, 1], [3, 0.6, 3.4], [6.1, 0.65, 4.4]];     // [across, how large, so far below the edge]
export function drawFlames(x, y, s, { now = 0, lit = 1000, left = 1000, n = 0 } = {}) {
  const k = clamp(lit / 220, 0, 1) * clamp(left / 380, 0, 1), beat = Math.floor(now / 85);
  if (k <= 0) return;
  paint(Math.round(x), Math.round(y), 0, s, box => {
    box(0, -BLOCK, BLOCK, BLOCK, `rgba(255,120,30,${(0.2 + 0.08 * hash(beat, n, 1)) * k})`);
    box(0, -BLOCK, BLOCK, 3, `rgba(255,190,70,${0.3 * k})`);
    TONGUES.forEach(([at, size, down], i) => {
      const high = (3.4 + 2.2 * hash(beat, n, i + 2)) * size * k, side = 0.9 * (hash(beat, n, i + 9) - 0.5), foot = down - BLOCK, wide = 2.6 * (0.6 + 0.4 * size);
      flameTongue(box, at, foot, high, wide, side);
    });
    // (And a spark that rises.)
    const run = now / 700 + n * 0.37 + 100, up = run % 1, small = 0.9 * k * (1 - up);
    box(1 + 7 * hash(Math.floor(run), n, 5), -BLOCK - 3 - 8 * up, small, small, FIRE[1]);
  });
}
// A block that has gone comes apart into nine pieces: they fly off, turning, hop once where the ground is, and are gone. (x, y) as for the cover it was
// part of, b: the block as it was, ms: since then. how: 'mined' they drop down before it, 'blown' away from where the dynamite was (from, a place as
// blocks have one), 'burnt' black and small. Nothing is left to draw from PIECES on.
export const PIECES = 1050;
const CHARRED = '#2B1D1A';
export function drawPieces(who, x, y, s, b, ms, { how = 'mined', from = null, cloth = null } = {}) {
  if (ms >= PIECES) return;
  const { art, colors: own } = KINDS[b.of], rows = art[b.of === 'stone' ? b.n % 3 : b.n % art.length], t = ms / 1000, g = b.of === 'wool' || how === 'burnt' ? 170 : 240;
  const colors = Object.fromEntries(Object.entries(own ?? tones(cloth ?? ownColor(who, 'main', b.n))).map(([k, color]) => [k, how === 'burnt' && color[0] === '#' ? blendHex(color, CHARRED, 0.72) : color]));
  const far = from ? Math.hypot(b.at - from.at, b.up - from.up) || 1 : 1, away = from ? [(b.at - from.at) / far, (b.up - from.up) / far] : [0, 0];
  for (let i = 0; i < 9; i++) {
    const c = i % 3, r = Math.floor(i / 3), h = k => hash(i + 9 * k, b.at * 7 + b.up, b.near + 3), out = [c - 1, 1 - r];
    const [vx, vy] = how === 'blown' ? [away[0] * 46 + out[0] * 24 + 26 * (h(1) - 0.5), 40 + Math.max(0, away[1]) * 40 + out[1] * 16 + 30 * h(2)]
      : how === 'burnt' ? [out[0] * 14 + 12 * (h(1) - 0.5), 26 + 22 * h(2)] : [out[0] * 17 + 14 * (h(1) - 0.5), 16 + out[1] * 14 + 16 * h(2)];
    // Up and down to the ground, and there one low hop.
    const from0 = b.up * BLOCK + BLOCK - 3 * r - 3, down = Math.sqrt(vy * vy + 2 * g * from0), lands = (vy + down) / g, hop = 0.32 * down, late = Math.min(t - lands, 2 * hop / g), run = late > 0 ? lands + 0.35 * late : t;
    const high = late > 0 ? hop * late - g * late * late / 2 : from0 + vy * t - g * t * t / 2, px = (b.at - 1) * BLOCK + 3 * c + 1.5 + vx * run, turn = (h(3) - 0.5) * 16 * run, size = (how === 'burnt' ? 0.7 : 1) * clamp((PIECES - ms) / 260, 0, 1);
    paint(x + px * s, y - (high + 1.5 * size) * s, turn, s * size, box => put(box, rows.slice(3 * r, 3 * r + 3).map(row => row.slice(3 * c, 3 * c + 3)), colors, -1.5, -1.5, 0.05));
  }
}

// ---------- the dynamite ----------
// A bundle of red sticks, a block's size: three in front and the ends of those behind, a dark band round them, and a cord out of its
// middle that burns down. burnt: how much of it is gone (0 to 1); beat: how bright it is just now (0 to 1); lit: whether it burns.
const STICKS = [
  '...pPp...',
  'pPprlrpPp',
  'rlrrlrrlr',
  'rlkrlkrlk',
  'rlkrlkrlk',
  'gGgGgGggg',
  'ggggggggh',
  'rlkrlkrlk',
  'rlkrlkrlk',
  'kkKkkKkkK',
];
// Its colors, and what they are at the brightest.
const RED = { r: ['#D8322C', '#FF9A4D'], l: ['#F4695A', '#FFF3C4'], k: ['#9C1B20', '#F05A2B'], K: ['#6E1118', '#C73A1E'], p: ['#F3DDB5', '#FFFBE6'], P: ['#C9A673', '#FFE3A0'], g: ['#33282C', '#8A4A2C'], G: ['#57454B', '#C98246'], h: ['#241B1F', '#6B3520'] };
const CORD = [[0.2, -10.8], [0.2, -11.8], [0.6, -12.8], [1.4, -13.6], [2.4, -14], [3.4, -14], [4.3, -13.6], [5, -12.9]], FUSE = ['#EAD9B0', '#A98B5A'];
export const FIRE = ['#FFFBE0', '#FFD84A', '#FF9A2E', '#EF4F1C', '#A3240F'];
export function drawDynamite(x, y, s, { burnt = 0, beat = 0, lit = false, now = 0 } = {}) {
  const swell = 1 + 0.1 * beat * clamp(burnt * 2 - 1, 0, 1), u = s * swell, X = Math.round(x), Y = Math.round(y);
  const cord = CORD.slice(0, Math.max(1, Math.ceil(CORD.length * (1 - burnt)))), colors = Object.fromEntries(Object.entries(RED).map(([k, [a, b]]) => [k, beat ? blendHex(a, b, beat) : a]));
  paint(X, Y, 0, u, box => {
    put(box, STICKS, colors, -BLOCK / 2, -10);
    cord.forEach(([l, t], i) => box(l - 0.6, t, 1.2, 1.2, FUSE[i & 1]));
  });
  if (lit) { const [l, t] = cord.at(-1); drawSpark(X + (l + 0.2) * u, Y + (t + 0.4) * u, s, now); }
}
// Where a cord burns: a small star, and what flies off it.
export function drawSpark(x, y, s, now = 0) {
  const k = Math.floor(now / 50);
  paint(x, y, k * 0.7, s, box => { box(-0.5, -2.2, 1, 4.4, FIRE[1]); box(-2.2, -0.5, 4.4, 1, FIRE[1]); });
  paint(x, y, k * 0.7 + 0.78, s, box => { box(-0.4, -1.5, 0.8, 3, FIRE[2]); box(-1.5, -0.4, 3, 0.8, FIRE[2]); box(-0.8, -0.8, 1.6, 1.6, FIRE[0]); });
  for (let i = 0; i < 5; i++) { const a = -0.3 - hash(i, k, 3) * 2.4, r = 2.4 + 3 * hash(i, k, 4); paint(x + Math.cos(a) * r * s, y + Math.sin(a) * r * s, 0, s, box => box(-0.4, -0.4, 0.8, 0.8, FIRE[1 + i % 2])); }
}

// ---------- the tools ----------
// For what each kind of block is made of (MATERIALS in playercover.js), and the sword for each other. They stand up from the hand, and turn with it: draw(hand, angle, u) as inHand
// asks for it (playersewing.js). fine: the better one, a gem set in gold: only that gets through obsidian. now: the time its sparkle goes by (left out: the clock's).
const IRON = { h: '#E4EAF1', m: '#B3BDCA', l: '#6E7A8A' }, GOLD = { h: '#FFEFB0', m: '#EDB93F', l: '#9A6416' };
// A gem has its owner's color, as the stone of that color has it: deep, and light along its edges (a light blue one's, too). By the color's hue (degrees in
// OKLab), from each to the next: e its edge, h m l its facets from light to dark (w: where it always shines).
const RUBY = ['#FFDCE2', '#FF5F7F', '#D91443', '#850730'], AMBER = ['#FFF1C4', '#FFB43C', '#DD7710', '#8A3F08'], CITRINE = ['#FFFCDD', '#FFE458', '#EBB010', '#966406'];
const EMERALD = ['#D2FFE2', '#43DB8C', '#0F9A57', '#055A38'], TEAL = ['#D8F3F0', '#2C9292', '#0E6A70', '#063B48'], SAPPHIRE = ['#D9DBFF', '#5570EE', '#2138B6', '#0F1A6B'], AMETHYST = ['#F2DEFF', '#BA80FF', '#7A35CF', '#43147C'], ROSE = ['#FFE0F2', '#FF80C5', '#DE3A99', '#881461'];
const STONES = [[-10, ROSE], [12, RUBY], [36, RUBY], [52, AMBER], [76, AMBER], [90, CITRINE], [108, CITRINE], [142, EMERALD], [180, EMERALD], [196, TEAL], [212, SAPPHIRE], [276, SAPPHIRE], [296, AMETHYST], [314, AMETHYST], [336, ROSE], [350, ROSE]];
// Without a color of its own it's a smoky quartz, and in white a clear crystal, with the rainbow in it.
const QUARTZ = ['#FFF3E6', '#D4B59C', '#8A6552', '#37241F'], CLEAR = ['#FFFFFF', '#F8F1FA', '#D8C9E4', '#8D79A3'], FIRES = { x: '#FFA9D4', y: '#FFDC7A', z: '#9BEBC6' };
export function gemOf(cloth) {
  const [L, A, B] = cloth[0] === '#' ? toLab(cloth) : [1, 0, 0], hue = (Math.atan2(B, A) * 360 / TAU + 370) % 360 - 10;
  const facets = ([e, h, m, l]) => ({ e, h, m, l, x: h, y: m, z: m, w: '#FFFFFF' });
  if (Math.hypot(A, B) < 0.035) return L > 0.8 ? { ...facets(CLEAR), ...FIRES } : facets(QUARTZ);
  const i = Math.max(1, STONES.findIndex(([at]) => at >= hue)), [from, a] = STONES[i - 1], [to, b] = STONES[i];
  return facets(a.map((color, k) => blendHex(color, b[k], (hue - from) / (to - from))));
}
const AXE = ['.....hh', '...hmmh', 'hhmmmmh', 'mmmmmmh', 'mmmmmmh', 'l.lmmmh', '...lmmh', '....lmh', '.....lh'];
const GEM_AXE = ['.....ee', '...eehe', 'eeehwhe', 'hhhwhxe', 'mmhhmhe', 'mmmymhe', 'l.lmmhe', '...lzhe', '....lme', '.....le'];
// One end of it is a point, the other a flat edge.
const PICKAXE = ['....hhhhhh....', '.hhmmmmmmmhh..', 'hmmmmlllmmmmh.', 'mmml.....lmmmh', 'mml........lmm', 'll...........m', '.............l'];
const GEM_PICKAXE = ['....eee.eee....', '..eehhh.hhheee.', '.ehwhxm.mmhhhhe', 'ehwhmml.lmmxhhe', 'ehhml.....lmyhe', 'ehml.......mmhe', 'eml........lzhe', 'ml..........lme', 'l............le'];
export const toolOf = (me, tool, fine = false, { now } = {}) => ({ x, y }, angle, size) => {
  const u = tool === 'shears' ? 0.7 * size : size;                    // (they are the smallest of them)
  const own = ownColor(me, 'main'), head = fine ? gemOf(own) : IRON, set = fine ? GOLD : IRON, { h, m, l } = head, { ctx } = env;
  paint(x, y, angle, u, box => {
    if (tool === 'shears') {
      // Two blades that cross, and two rings in its owner's color.
      for (const way of [-1, 1]) {
        ctx.save(); ctx.translate(way * 2.7 * u, 0);
        for (const [l, t, w, h] of [[-1.6, -3, 3.2, 1.3], [-1.6, 1.4, 3.2, 1.3], [-2.6, -2.2, 1.3, 4.2], [1.3, -2.2, 1.3, 4.2]]) box(l, t, w, h, own);
        box(-1.6, -3, 3.2, 0.5, 'rgba(255,255,255,0.4)'); box(-1.6, 2.2, 3.2, 0.5, 'rgba(0,0,0,0.25)');
        ctx.restore();
      }
      for (const way of [-1, 1]) {
        ctx.save(); ctx.translate(0, -5 * u); ctx.rotate(way * 0.2);
        box(-1.1, -7.6, 2.2, 8.6, m); box(-0.8, -8.6, 1.6, 1.1, m); box(-0.4, -9.5, 0.8, 1, m); box(way < 0 ? 0.3 : -1.1, -8, 0.8, 8.6, way < 0 ? l : h);
        if (fine) { box(way < 0 ? -1.1 : 0.7, -7.8, 0.5, 8, head.e); box(-0.4, -9.5, 0.8, 1, head.e); box(-0.5, -5.6, 0.9, 2.2, head.x); }
        box(-0.9, 0.4, 1.8, 2, set.l);
        ctx.restore();
      }
      box(-0.8, -5.8, 1.6, 1.6, set.h); box(-0.4, -5.4, 0.8, 0.8, set.l);
      return;
    }
    // A straight blade, light along the edge it strikes with, a guard of gold, and a grip in its owner's color.
    if (tool === 'sword') {
      box(-1.1, -10.6, 2.2, 8.6, m); box(0.2, -10.6, 0.9, 8.6, h); box(-1.1, -10.6, 0.6, 8.6, l); box(-0.7, -11.5, 1.6, 1, m); box(-0.1, -12.2, 0.9, 1.7, h);
      box(-2.8, -2.6, 5.6, 1.4, GOLD.m); box(-2.8, -2.6, 5.6, 0.5, GOLD.h); box(-2.8, -1.6, 5.6, 0.4, GOLD.l);
      box(-0.9, -1.3, 1.8, 3.9, own); box(-0.9, 0.2, 1.8, 0.5, 'rgba(0,0,0,0.3)'); box(-0.9, 1.6, 1.8, 0.5, 'rgba(0,0,0,0.3)'); box(-1.2, 2.4, 2.4, 1.1, GOLD.m);
      return;
    }
    // The haft, wound with a strip of its owner's cloth where the hand is.
    box(-0.9, -11, 1.8, 14, WOOD[0]); box(0.2, -11, 0.7, 14, WOOD[1]);
    for (const t of [-1.6, 0.2, 2]) { box(-1.1, t, 2.2, 1.2, own); box(-1.1, t, 2.2, 0.4, 'rgba(255,255,255,0.3)'); }
    if (tool === 'axe') {
      put(box, fine ? GEM_AXE : AXE, head, 0.6, fine ? -13.5 : -13, 0.08);
      box(-2.8, -11, 2.4, 3, set.m); box(-2.8, -8.6, 2.4, 0.7, set.l); box(-2.8, -11, 2.4, 0.7, set.h);
      if (fine) { box(-1.2, -11.5, 2.4, 4, set.m); box(-1.2, -11.5, 2.4, 0.7, set.h); box(-1.2, -8.2, 2.4, 0.7, set.l); }
      box(-0.9, -12.2, 1.8, fine ? 0.7 : 1.2, WOOD[0]);
      return;
    }
    put(box, fine ? GEM_PICKAXE : PICKAXE, head, fine ? -7.5 : -7, -13.4, 0.08);
    box(-1.7, -13.2, 3.4, 3.2, set.m); box(-1.7, -13.2, 3.4, 0.7, set.h); box(-1.7, -10.6, 3.4, 0.6, set.l);
  });
  if (fine) sparkle(x, y, angle, u, tool, now ?? clockNow());
};
// Now and then the light catches one of a gem's edges: a small star, for a moment, each time at another place.
const EVERY = 2400, SHINES = 420, CATCHES = { shears: [[-1.8, -11.5], [1.8, -10.5], [0.8, -8]], axe: [[5.6, -11], [3.4, -9.8], [6, -7]], pickaxe: [[-4.8, -10.8], [5.4, -10.4], [6.4, -7.6]] };
function sparkle(x, y, angle, u, tool, now) {
  const at = now % EVERY, k = Math.sin(Math.PI * at / SHINES);
  if (at >= SHINES) return;
  const [r, up] = CATCHES[tool][Math.floor(now / EVERY) % 3], c = Math.cos(angle), s = Math.sin(angle);
  paint(x + (r * c - up * s) * u, y + (r * s + up * c) * u, 0, u, box => { const l = 0.6 + 2 * k; box(-0.35, -l, 0.7, 2 * l, '#FFFFFF'); box(-l, -0.35, 2 * l, 0.7, '#FFFFFF'); box(-0.8, -0.8, 1.6, 1.6, '#FFFFFF'); });
}

// ---------- the fire ball ----------
// A lump of pitch that burns: dark crust, and the glow in its cracks. (x, y): its middle. way: the angle it flies at; null: it is in a hand, and the flames go up.
const PITCH = ['..oyyo..', '.yywyoo.', 'oywyokko', 'yyyokkor', 'yookoyor', 'okkoyokr', '.kooorr.', '..rrrr..'], EMBER = { k: '#5A1D12', r: '#C93A14', o: '#FF7A1F', y: '#FFC93C', w: '#FFF6C8' };
export function drawFireball(x, y, s, { way = null, now = 0, size = 1 } = {}) {
  const u = s * size, back = way === null ? -Math.PI / 2 : way + Math.PI, long = way === null ? 9 : 18, t = now / 90;
  // The flames, from the outer ones in.
  for (const [k, wide, far] of [[4, 5, 1], [3, 4.6, 0.86], [2, 3.6, 0.68], [1, 2.4, 0.48]]) for (let i = 0; i <= 14; i++) {
    const q = i / 14, r = long * far * q, w = wide * (1 - q) ** 0.8 * (0.85 + 0.3 * hash(i, k, Math.floor(t))), side = Math.sin(q * 5 + t * 2 + k) * q * 1.3;
    paint(x, y, back + Math.PI / 2, u, box => box(side - w, -r - 0.6, 2 * w, long / 14 * far + 0.7, FIRE[k]));
  }
  if (way !== null) for (let i = 0; i < 9; i++) { const q = 0.5 + 0.8 * hash(i, 2, Math.floor(t)), a = back + (hash(i, 7, Math.floor(t)) - 0.5) * 0.6; paint(x + Math.cos(a) * long * q * u, y + Math.sin(a) * long * q * u, 0, u, box => box(-0.5, -0.5, 1, 1, FIRE[1 + i % 3])); }
  paint(x, y, 0, u, box => { box(-2.6, -4.8, 5.2, 9.6, FIRE[3]); box(-4.8, -2.6, 9.6, 5.2, FIRE[3]); box(-3.8, -3.8, 7.6, 7.6, FIRE[3]); put(box, PITCH, EMBER, -4, -4); });
}
// It bursts, and so does dynamite: t from 0 to 1. big: how far it goes, its pixels.
export function drawBlast(x, y, s, { t = 0.4, big = 15, seed = 1 } = {}) {
  const { ctx } = env, out = 1 - (1 - t) ** 3;
  // A ring of smoke, tongues of fire, and the white middle that is gone first.
  for (let i = 0; i < 26; i++) { const a = TAU * (i + hash(i, seed, 1)) / 26, r = big * out * (0.72 + 0.4 * hash(i, seed, 2)), w = (2.2 + 2.4 * hash(i, seed, 3)) * (1 - 0.5 * t); ctx.globalAlpha = 0.85 * (1 - t); paint(x + Math.cos(a) * r * s, y + Math.sin(a) * r * s, a, s, box => box(-w / 2, -w / 2, w, w, i % 3 ? '#6B5A58' : '#A39490')); }
  ctx.globalAlpha = 1;
  for (const [k, far, n] of [[4, 0.95, 18], [3, 0.82, 16], [2, 0.64, 14], [1, 0.46, 12], [0, 0.28, 8]]) {
    const live = clamp(1.25 - t * (1.15 + 0.12 * (4 - k)), 0, 1);
    if (live) for (let i = 0; i < n; i++) { const a = TAU * (i + 0.6 * hash(i, seed, k + 9)) / n, r = big * out * far * (0.75 + 0.5 * hash(i, seed, k + 20)), w = big * 0.3 * far * live; paint(x + Math.cos(a) * r * 0.55 * s, y + Math.sin(a) * r * 0.55 * s, a, s, box => box(-w, -w / 2, 2 * w, w, FIRE[k])); }
  }
  if (t < 0.55) paint(x, y, 0.4, s, box => { const w = big * 0.34 * (1 - t); box(-w, -w, 2 * w, 2 * w, FIRE[1]); box(-0.7 * w, -0.7 * w, 1.4 * w, 1.4 * w, FIRE[0]); });
  for (let i = 0; i < 18; i++) { const a = TAU * hash(i, seed, 30), r = big * out * (0.8 + 0.7 * hash(i, seed, 31)), w = 1.4 * (1 - t); paint(x + Math.cos(a) * r * s, y + Math.sin(a) * r * s, 0, s, box => box(-w / 2, -w / 2, w, w, FIRE[1 + i % 3])); }
}

// ---------- the bottles and the pear ----------
// A round little bottle with a cork and a thread round its neck. What is in it says its color and the sign on it: quick two arrowheads, high one that
// points up, unseen a ring. (x, y): its middle.
export const DRINKS = {
  quick: { colors: ['#38B6F2', '#A9E6FF', '#1C7FC0'], sign: ['w..w.', 'ww.ww', 'w..w.'] },
  high: { colors: ['#4FCB7C', '#C6F6D2', '#2A9854'], sign: ['..w..', '.www.', 'wwwww'] },
  unseen: { colors: ['#A493FF', '#E4DEFF', '#7463DB'], sign: ['.www.', 'w...w', '.www.'] },
};
const BOTTLE = [
  '...cCc...',
  '...ccC...',
  '..tttTT..',
  '...g.g...',
  '..g...g..',
  '.g.....g.',
  'giLLLLLdg',
  'gLLLLLLdg',
  'gLLLLLLdg',
  '.gLLLLdg.',
  '..ggggg..',
];
export function drawBottle(who, x, y, s, kind, { angle = 0, full = 1, size = 1, open = false } = {}) {
  const { colors: [main, light, dark], sign } = DRINKS[kind], more = angle ? 0.04 : 0;
  paint(x, y, angle, s * size, box => {
    box(-2.5, -1.5, 5, 6, 'rgba(225,245,250,0.28)'); box(-3.5, 0, 7, 4.5, 'rgba(225,245,250,0.28)');
    const rows = BOTTLE.map((row, r) => (open && r < 2 ? '.........' : r > 5 && r < 6 + 4 * (1 - full) ? row.replace(/[iLd]/g, '.') : row));
    put(box, rows, { c: '#C99461', C: '#8F6238', t: ownColor(who, 'main'), T: ownColor(who, 'bright'), g: '#BFE3EC', L: main, i: light, d: dark }, -4.5, -5.5, more);
    if (full > 0.5) put(box, sign, { w: '#FFFFFF' }, -2.5, 1.5, more);
    box(-2.4, -0.6, 1, 1, 'rgba(255,255,255,0.9)');
  });
}
// It heals: a pear, all of gold.
const PEAR = [
  '....s....',
  '...svVV..',
  '...oovV..',
  '..owgo...',
  '..owgo...',
  '.owggdo..',
  'owwgggdo.',
  'owggggdo.',
  'oggggddo.',
  '.ogdddo..',
  '..oooo...',
];
export function drawPear(x, y, s, { angle = 0, size = 1 } = {}) {
  paint(x, y, angle, s * size, box => {
    put(box, PEAR, { s: '#7A5331', v: '#7CCB52', V: '#4D9A35', o: '#B8740F', w: '#FFF3B0', g: '#FFCB3D', d: '#EE9F1E' }, -4, -5.5, angle ? 0.04 : 0);
  });
  paint(x + 4 * s * size, y - 1.5 * s * size, 0, s * size, box => { box(-0.3, -1.6, 0.6, 3.2, '#FFFFFF'); box(-1.6, -0.3, 3.2, 0.6, '#FFFFFF'); });
}

// ---------- the bed's end ----------
// What stays: the end with the pillow has lost its feet, the other one is boards, with the blanket in a heap over them, and some down.
export function drawWreck(who, x, y, s, { dir = 1, cloth = null, dim = 0 } = {}) {
  const colors = bedColors(who, cloth, dim), X = Math.round(x), Y = Math.round(y), { ctx } = env;
  ctx.save(); ctx.beginPath(); ctx.rect(X - 40 * s, Y - 40 * s, 80 * s, 40 * s); ctx.clip();
  for (const [at, turn, long] of [[-1.5, -0.3, 8.5], [1.5, 0.5, 7], [7.5, 1.05, 6.5]]) board(X + dir * at * s, Y, turn * dir, s, long, colors);
  half(X - dir * 11 * s, Y - 0.6 * s, 0.14 * dir, s, dir, 0, colors);
  board(X + dir * s, Y - 0.4 * s, -1.42 * dir, s, 8, colors);
  paint(X, Y, 0, s, box => put(box, dir > 0 ? RAGS : flipped(RAGS), colors, dir > 0 ? -4 : -14, -4));
  ctx.restore();
}
const board = (x, y, turn, s, long, { o, O }) => paint(x, y, turn, s, box => { box(-0.9, -long, 1.8, long, o); box(0.2, -long, 0.7, long, O); box(-0.9, -long - 0.8, 0.9, 0.9, o); });
// The blanket in a heap over the boards, and down.
const RAGS = [
  '.......LLL........',
  '....LLbbbbbL......',
  '..pLbbtbbbbbLL..q.',
  'pqpdbbbbdbbtbbbdpp',
];
// One half of it, on its outer foot: 0 the one with the pillow.
function half(x, y, turn, s, dir, which, colors) {
  const rows = BED_ART.map(row => (which ? row.slice(9) : row.slice(0, 9))), end = which ? 1 : -1;
  const torn = rows.map((row, r) => { const cut = [1, 0, 2, 1, 0, 1][r], a = [...row]; for (let i = 0; i < cut; i++) a[which ? i : 8 - i] = '.'; return a.join(''); });
  paint(x, y, turn, s, box => put(box, dir > 0 ? torn : flipped(torn), colors, end * dir > 0 ? -9 : 0, -BED.high, 0.04));
}
// The moment it breaks, t from 0 to 1: both halves up in the air and turning, boards, feathers, bits of the blanket.
export function drawBedBreaks(who, x, y, s, { dir = 1, cloth = null, t = 0.4 } = {}) {
  const colors = bedColors(who, cloth), { ctx } = env, up = Math.sin(Math.PI * clamp(t, 0, 1)), out = 1 - (1 - t) ** 2;
  // (Light behind it, that gets shorter as it flies apart.)
  for (let i = 0; i < 15; i++) { const a = Math.PI * (1 + (i + 0.5) / 15), r0 = 7 + 13 * out, long = (5 + 5 * hash(i, 5, 5)) * (1 - t); paint(x + Math.cos(a) * r0 * s, y - 3 * s + Math.sin(a) * r0 * s, a, s, box => { box(0, -0.45, long, 0.9, FIRE[1]); box(0, -0.45, long * 0.6, 0.9, FIRE[0]); }); }
  half(x - dir * (10 + 4 * out) * s, y - 5 * up * s, -dir * 0.45 * up, s, dir, 0, colors); half(x + dir * (10 + 5 * out) * s, y - 6 * up * s, dir * 0.55 * up, s, dir, 1, colors);
  for (let i = 0; i < 30; i++) {
    const a = -Math.PI * (0.06 + 0.88 * (i + hash(i, 1, 8)) / 30), r = (4 + 20 * hash(i, 2, 8)) * out, kind = i % 5, px = x + (Math.cos(a) * r - dir * (kind < 3 ? 4 : 0)) * s, py = y - 4 * s + Math.sin(a) * r * s, turn = 6 * hash(i, 3, 8);
    paint(px, py, turn, s, box => {
      if (kind < 3) { box(-1, -0.4, 2, 0.8, '#FFFFFF'); box(-0.4, 0.2, 1.4, 0.5, '#D9D6E2'); } else if (kind === 3) box(-1, -1, 2, 2, i % 2 ? colors.b : colors.t); else { box(-2, -0.6, 4, 1.2, colors.o); box(-2, 0.2, 4, 0.4, colors.O); }
    });
  }
}
