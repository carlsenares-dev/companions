// What a snowman (snowman.js) looks like: soft round balls that sit in one another, light blue with a blue shade to the lower right, so that it shows on a
// white page as well as on a dark one. There are three sizes of them (`size`), each with drawings of its own: a big one of three balls and a small one of two, both as wide at the foot, and a tiny one
// of two little balls, about half as wide and as high as the small one, like a child beside the big one.
// Few marks: two coal eyes and a carrot, coal buttons, twigs for arms, a hat in its builder's color and a scarf in the friend's. A tiny one has its two eyes, a little carrot, and either
// a scarf or a little hat, never both. No two need to be the same: which hat, how the carrot is, how its head sits, how its arms are and how many buttons goes by chance (dressFor),
// and one is a row higher or lower than the next (`rows`).
// Its face can look: `gaze` is [to the side, up or down], each -1, 0 or 1, and moves eyes and carrot (snowman.js says where it looks).
// It melts in pictures: 0 is all of it, the last of STAGES a little heap with what it wore: its hat, or the scarf of one that had none.
//
// Everything is squares, [column, row, color]: column 0 is its middle one, row -1 the lowest, which stands on the ground. Its own colors are `man` in snow.js.
import { env, pick, chance } from '../core.js';
import { mixHex, blendHex } from '../color.js';
import { SNOW_WEATHER } from './snow.js';
import { keeps } from '../lost.js';

const { man } = SNOW_WEATHER.colors, { snow } = man;

// ---------- a ball ----------
const ROUND = 2.2;                                        // how round: 2 is a circle (spiky when it is small), more is a softer, fuller one
const insideOf = (across, tall) => (c, r) => Math.abs((c + 0.5 - across / 2) / (across / 2)) ** ROUND + Math.abs((r + 0.5 - tall / 2) / (tall / 2)) ** ROUND <= 1;
// Lumps on one that is rolled, which go round with it and tell that it turns, on the person's ball as well (balllook.js): [angle, how far out of all the way to the rim, for balls from so many squares
// across on, how large of that way]. (One of these here is a square, whatever it says.)
export const LUMPS = [[0.6, 0.5, 4, 0.24], [3.5, 0.45, 6, 0.2], [5.3, 0.62, 10, 0.17]];
// Its squares, the upper left one [0, 0]: `across` wide and `tall` high. `turn`: how far it has rolled (radians), or null for one that stands.
export function ballSquares(across, tall = across, turn = null) {
  const inside = insideOf(across, tall), band = across >= 7 ? 1 : 0.6, squares = [], lumps = new Set();
  if (turn !== null) for (const [angle, out, from] of LUMPS) if (across >= from) {
    lumps.add(`${Math.floor(across / 2 + Math.cos(angle + turn) * out * across / 2)},${Math.floor(tall / 2 + Math.sin(angle + turn) * out * tall / 2)}`);
  }
  for (let r = 0; r < tall; r++) for (let c = 0; c < across; c++) {
    if (!inside(c, r)) continue;
    // In the shade: what a little further to the lower right is no longer the ball, and a little more of that corner on a large one.
    const edge = !inside(c + band, r + band) || (across >= 11 && !inside(c + 2, r + 2) && !inside(c + 1.4, r) && !inside(c, r + 1.4));
    // (And its outermost squares toward the light: a hint of blue, as the top of the lying snow has it, so that it ends where it does on a white page.)
    const rim = !edge && (!inside(c - 1, r) || !inside(c, r - 1));
    squares.push([c, r, edge ? snow.shade : rim ? snow.rim : lumps.has(`${c},${r}`) ? snow.lump : snow.body]);
  }
  return squares;
}
// A ball alone, its middle at (0, 0).
export const loneBall = (across, tall = across, turn = null) => moved(ballSquares(across, tall, turn), -(across >> 1), -(tall >> 1));

// ---------- its dress ----------
// The hats, their lowest row on top of the head. m: its color, d: darker, l: lighter, the others as in `own` (a color, or one of those three).
const HATS = {
  top: { rows: ['..mmmmd..', '..mmmmd..', '..bbbbb..', 'mmmmmmmmd'], own: { b: man.band } },
  bobble: { rows: ['...ww....', '...ww....', '..mmmmd..', '.mmmmmmd.', '.wwwwwww.'], own: { w: 'l' } },
  bucket: { rows: ['..hhhhh..', '..mmmmd..', '..mmmmd..', '.hhhhhhh.'], own: { h: man.tin } },
  pot: { rows: ['....p....', '...pyp...', '....p....', '....g....', '.mmmmmmd.', '..mmmmd..', '..mmmmd..'], own: { p: man.petal, y: man.band, g: man.leaf } },
};
// The little ones of a tiny one.
const LITTLE_HATS = {
  top: { rows: ['.mmd.', '.bbb.', 'mmmmd'], own: { b: man.band } },
  bobble: { rows: ['..w..', '.mmd.', 'wwwww'], own: { w: 'l' } },
  bucket: { rows: ['.mmd.', '.mmd.', 'hhhhh'], own: { h: man.tin } },
};
// What it can wear besides its balls, in the order it is put on. Some are put on piece by piece (PIECES): an eye after the other, each twig from its side.
export const DRESS = ['face', 'buttons', 'scarf', 'arms', 'hat'];
export const PIECES = { face: ['eye0', 'eye1', 'carrot'], buttons: ['button0', 'button1', 'button2'], arms: ['arm-1', 'arm1'] };

// How one is dressed: `size`: 'big', 'small' or 'tiny', `rows`: so many rows higher than usual (-1, 0 or 1), `scarf` and `cap`: the colors of scarf and hat (no scarf: null), face: 1, its carrot points right when it
// looks ahead, -1 left. `hat`: which one, or null; `carrot`: how long it is and whether its tip hangs; `tilt`: its head sits a square to that side; `arms`: how its twigs are; `buttons`: how many.
// (A tiny one with a scarf has it in the friend's color, or in its builder's own.)
export function dressFor({ scarf = null, cap, size = 'big', rows = 0, face = 1 }) {
  if (size === 'tiny') {
    const warm = chance(0.5);
    return { size, rows, face, scarf: warm ? scarf ?? cap : null, cap, hat: warm ? null : pick(Object.keys(LITTLE_HATS)), arms: null, buttons: 0, carrot: 'short', tilt: 0 };
  }
  return { size, rows, face, scarf, cap, hat: pick(Object.keys(HATS)), arms: pick(['up', 'out', 'wave']), buttons: pick([2, 2, 3]),
    carrot: pick(['short', 'long', 'long', 'hangs']), tilt: chance(0.4) ? pick([-1, 1]) : 0 };
}
// What this one wears, of DRESS.
export const dressOf = look => DRESS.filter(part => ({ buttons: look.buttons > 0, scarf: look.scarf, arms: look.arms, hat: look.hat })[part] ?? part === 'face');

// The balls from the lowest up: how many squares across and high, and by how many rows each is sunk into the one below (the lowest: into the ground, at the end of its days).
// Then what else changes as it melts: how far the hat has slid down over its eyes, the carrot (it `hangs`, then `lies` there), its arms (`droop`, then `lie` there)
// and in the end (`last`) that nothing else is left of it than the last thing it wears.
const TALL = [
  { balls: [[13, 9], [11, 7], [9, 7]], sunk: [0, 2, 2] },
  { balls: [[13, 8], [11, 7], [9, 7]], sunk: [0, 3, 3], hat: 1, carrot: 'hangs' },
  { balls: [[13, 8], [11, 6], [9, 6]], sunk: [1, 3, 3], hat: 2, carrot: 'hangs', arms: 'droop' },
  { balls: [[13, 7], [11, 6], [7, 5]], sunk: [1, 3, 2], hat: 2, carrot: 'hangs', arms: 'droop' },
  { balls: [[13, 7], [9, 6]], sunk: [1, 2], hat: 2, carrot: 'lies', arms: 'droop' },
  { balls: [[13, 6], [9, 5]], sunk: [2, 3], hat: 2, carrot: 'lies', arms: 'lie' },
  { balls: [[11, 7]], sunk: [3], hat: 1, carrot: 'lies', arms: 'lie' },
  { balls: [[9, 5]], sunk: [3], hat: 1, last: true },
];
const SMALL = [
  { balls: [[13, 10], [9, 8]], sunk: [0, 2] },
  { balls: [[13, 9], [9, 8]], sunk: [0, 3], hat: 1, carrot: 'hangs' },
  { balls: [[13, 9], [9, 7]], sunk: [1, 3], hat: 2, carrot: 'hangs', arms: 'droop' },
  { balls: [[13, 7], [7, 6]], sunk: [1, 2], hat: 2, carrot: 'hangs', arms: 'droop' },
  { balls: [[13, 7], [7, 5]], sunk: [2, 3], hat: 2, carrot: 'lies', arms: 'droop' },
  { balls: [[11, 5], [7, 4]], sunk: [2, 3], hat: 2, carrot: 'lies', arms: 'lie' },
  { balls: [[11, 7]], sunk: [4], hat: 1, carrot: 'lies', arms: 'lie' },
  { balls: [[9, 5]], sunk: [3], hat: 1, last: true },
];
const TINY = [
  { balls: [[7, 5], [5, 4]], sunk: [0, 1] },
  { balls: [[7, 5], [5, 4]], sunk: [0, 2], carrot: 'hangs' },
  { balls: [[7, 4], [5, 4]], sunk: [0, 2], hat: 1, carrot: 'hangs' },
  { balls: [[7, 4], [5, 3]], sunk: [0, 2], hat: 1, carrot: 'hangs' },
  { balls: [[7, 4], [5, 3]], sunk: [1, 2], hat: 1, carrot: 'lies' },
  { balls: [[7, 4]], sunk: [1], hat: 1, carrot: 'lies' },
  { balls: [[7, 3]], sunk: [1], hat: 1, carrot: 'lies' },
  { balls: [[5, 3]], sunk: [1], hat: 1, last: true },
];
// Of each size: its pictures, how far its eyes are from the middle, how far under the top of its head they are, and how far it reaches from its middle with all it has, and a little more.
const SIZES = { big: { stages: TALL, eye: 2, brow: 2, reach: 12 }, small: { stages: SMALL, eye: 2, brow: 2, reach: 12 }, tiny: { stages: TINY, eye: 1, brow: 1, reach: 5 } };
export const STAGES = TALL.length;
const formOf = ({ size }, stage) => SIZES[size].stages[stage];
export const reachOf = ({ size }) => SIZES[size].reach;

// Its balls: [{ across, tall, top, bottom, dc }], rows from the ground up, `n` of them (all, if not said); dc: how many columns beside the middle one it sits (its head, tilted).
// `press`: by how many rows each is pressed down for a moment (something has just come down on it): as much lower and wider.
export function ballsOf(look, stage = 0, n = 3, press = null) {
  const { balls, sunk } = formOf(look, stage), more = balls.length > 1 ? look.rows ?? 0 : 0;      // (its lowest ball is that much higher, as long as another one sits on it)
  let foot = 0;
  return balls.slice(0, n).map(([wide, tallest], i) => {
    const high = tallest + (i ? 0 : more), by = Math.min(press?.[i] ?? 0, high - 2), across = wide + 2 * Math.ceil(by / 2), tall = high - by, bottom = foot + sunk[i];
    foot = bottom - tall;
    return { across, tall, top: foot, bottom, dc: stage < 3 && i && i === balls.length - 1 ? look.tilt ?? 0 : 0 };
  });
}
// How many squares high it is, without its hat.
export const heightOf = (look, stage = 0) => -ballsOf(look, stage).at(-1).top;

export const shades = color => ({ m: color, d: mixHex(color, 0.76), l: blendHex(color, '#FFFFFF', 0.4) });
const row = (from, to, r, color) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, r, color]);
const moved = (list, dc, dr) => list.map(([c, r, color]) => [c + dc, r + dr, color]);
const mirrored = list => list.map(([c, r, color]) => [-c, r, color]);
const AHEAD = [0, 0];

// Each thing it wears, where that is at this stage. (`gaze`: where its face looks.)
const parts = {
  eyes(look, form, balls, [gx, gy] = AHEAD) {
    if (form.carrot === 'lies' && balls.length < 2) return [];
    const { top, dc } = balls.at(-1), { eye, brow } = SIZES[look.size], e = top + brow + gy;
    return [[dc - eye + gx, e, man.coal], [dc + eye + gx, e, man.coal]];
  },
  carrot(look, form, balls, [gx, gy] = AHEAD) {
    if (look.size === 'tiny') return littleCarrot(look, form, balls, gx, gy);
    const { carrot } = form;
    const { top, dc, across } = balls.at(-1), r = top + 3 + gy, [bright, dark] = man.carrot, f = look.face, long = look.carrot !== 'short', half = across >> 1;
    if (carrot === 'lies') return moved(f < 0 ? mirrored([...row(7, 9, -1, bright), [10, -1, dark]]) : [...row(7, 9, -1, bright), [10, -1, dark]], 0, 0);
    if (carrot === 'hangs') return [[dc, r, bright], [dc + f, r, bright], [dc + f, r + 1, bright], [dc + 2 * f, r + 1, bright], [dc + 2 * f, r + 2, dark]];
    // Ahead it is seen from its end, short; to a side it reaches out past the head.
    const to = gx || f, from = gx ? gx : 0, n = gx ? (long ? half + 2 - Math.abs(gx) : half + 1 - Math.abs(gx)) : long ? 3 : 2;
    return Array.from({ length: n }, (_, i) => [dc + from + to * i, r + (i === n - 1 && n > 2 && look.carrot === 'hangs' ? 1 : 0), i === n - 1 && n > 2 ? dark : bright]);
  },
  // (`nose`: where the carrot points, when that isn't where the eyes look.)
  face: (look, form, balls, gaze, nose = gaze) => [...parts.carrot(look, form, balls, nose), ...parts.eyes(look, form, balls, gaze)],
  buttons(look, form, balls) {
    if (balls.length < 2) return [];
    const on = balls[balls.length > 2 ? 1 : 0], next = balls[balls.length > 2 ? 0 : 1], top = balls.length > 2 ? on.top : next.bottom;
    const rows = balls.length > 2 ? [top + 2, top + 4, on.bottom + 1] : [top + 1, top + 3, top + 5];
    return rows.slice(0, look.buttons).filter(r => r < -1).map(r => [0, r, man.coal]);
  },
  scarf(look, form, balls) {
    if (!look.scarf) return [];
    const { m, d, l } = shades(look.scarf), f = look.face;
    if (look.size === 'tiny') {
      // (Round its neck, one end hanging down; in the end it lies over what is left of it.)
      const { dc, top, bottom } = balls.at(-1), n = balls.length < 2 ? top : bottom - 1, half = form.last ? 2 : balls.length < 2 ? 3 : 2;
      return [...row(dc - half, dc + half - 1, n, m), [dc + half, n, d], [dc - 2 * f, n + 1, m], ...(balls.length < 2 ? [] : [[dc - 2 * f, n + 2, d]])];
    }
    if (balls.length < 2) return [...row(-10, -7, -1, m), [-11, -1, l], [-6, -1, d]];
    const head = balls.at(-1), n = head.bottom - 1, half = (head.across >> 1) - 1, dc = head.dc;
    return [...row(dc - half, dc + half - 2, n, m), ...row(dc + half - 1, dc + half, n, d), [dc - 3 * f, n + 1, m], [dc - 3 * f, n + 2, f > 0 ? m : d]];
  },
  arms: (look, form, balls) => [...armSquares(look, form, balls, -1), ...armSquares(look, form, balls, 1)],
  hat: (look, { hat = 0 }, balls) => (!look.hat ? [] : moved(hatSquares(look), balls.at(-1).dc, balls.at(-1).top - 1 + hat)),
};
// The carrot of a tiny one: a square and its tip; to a side it reaches out past the head, too.
function littleCarrot({ face: f }, { carrot }, balls, gx, gy) {
  const { top, dc } = balls.at(-1), r = top + 2 + gy, [bright, dark] = man.carrot;
  if (carrot === 'lies') return [[4 * f, -1, bright], [5 * f, -1, dark]];
  if (carrot === 'hangs') return [[dc, r, bright], [dc + f, r + 1, dark]];
  return gx ? [[dc + gx, r, bright], [dc + 2 * gx, r, bright], [dc + 3 * gx, r, dark]] : [[dc, r, bright], [dc + f, r, dark]];
}
// A twig on that side: out of the middle ball (of two: the lower one's shoulder) and up, with a little fork.
const TWIGS = {
  up: [[0, 0], [1, -1], [2, -2], [2, -3], [3, -2]],
  out: [[0, 0], [1, 0], [2, -1], [3, -1], [2, -2]],
  droop: [[0, 0], [1, 1], [2, 2], [2, 3], [3, 2]],
};
function armSquares(look, { arms }, balls, side) {
  if (!look.arms) return [];
  if (arms === 'lie') return side < 0 ? [...row(-12, -8, -1, man.twig), [-11, -2, man.twig]] : [];
  const ball = balls[balls.length < 3 ? 0 : 1], half = (ball.across >> 1) + 1, a = ball.top + (balls.length < 3 ? 1 : 2);
  // (Waving: the one on the side it faces is up, the other out.)
  const how = arms === 'droop' ? 'droop' : look.arms === 'wave' ? (side === look.face ? 'up' : 'out') : look.arms;
  return (TWIGS[how] ?? TWIGS.up).map(([c, r]) => [side * (half + c), a + r, man.twig]).filter(([, r]) => r < 0);
}
for (const [i] of PIECES.buttons.entries()) parts[`button${i}`] = (look, form, balls) => parts.buttons(look, form, balls).slice(i, i + 1);
for (const i of [0, 1]) parts[`eye${i}`] = (look, form, balls, gaze) => parts.eyes(look, form, balls, gaze).slice(i, i + 1);
for (const side of [-1, 1]) parts[`arm${side}`] = (look, form, balls) => armSquares(look, form, balls, side);

// The row its hat stands on.
export const hatRow = (look, stage = 0) => ballsOf(look, stage).at(-1).top - 1 + (formOf(look, stage).hat ?? 0);
function hatSquares({ size, hat, cap }) {
  const { rows, own } = (size === 'tiny' ? LITTLE_HATS : HATS)[hat], its = shades(cap);
  return rows.flatMap((line, r) => [...line].flatMap((k, c) => (k === '.' ? [] : [[c - (line.length >> 1), r - rows.length + 1, its[own[k]] ?? own[k] ?? its[k]]])));
}
// The squares of a part of its dress, or of a piece of one.
export const partSquares = (look, part, stage = 0, gaze = AHEAD) => parts[part](look, formOf(look, stage), ballsOf(look, stage), gaze);
const ballAt = ({ across, tall, top, dc }) => moved(ballSquares(across, tall), dc - (across >> 1), top);

// All of it but its hat, from behind to the front: `n` balls, and of its dress what `has(part)` says (a part, or a piece of one). `snowed`: squares that snow lies on,
// [column, row]. `gaze`: where it looks, `nose`: where its carrot points by then. `press`: as ballsOf has it. `shift`: the one on top lies so many columns beside its place. `only`: just its face, or all but that
// (`body`). (What is in the ground isn't there.)
export function manSquares(look, stage = 0, { n = 3, has = () => true, snowed = [], gaze = AHEAD, nose = gaze, press = null, shift = 0, only: just = null } = {}) {
  const form = formOf(look, stage), only = form.last ? dressOf(look).at(-1) : null, whole = ballsOf(look, stage), balls = ballsOf(look, stage, n, press), at = new Map();
  if (shift) balls.at(-1).dc += shift;
  // (Its dress is where it is on all of it, and goes down with what is pressed.)
  const down = press ? balls.at(-1).top - whole[balls.length - 1].top : 0;
  const one = part => moved(parts[part](look, form, whole, part === 'carrot' ? nose : gaze, nose), 0, down);
  const of = part => (only && only !== part ? [] : has(part) ? one(part) : (PIECES[part] ?? []).filter(has).flatMap(one));
  const add = list => { for (const [c, r, color] of list) if (r < 0) at.set(`${c},${r}`, [c, r, color]); };
  if (just !== 'face') {
    add(of('arms'));
    for (const ball of balls) add(ballAt(ball));
    for (const part of ['buttons', 'scarf']) add(of(part));
  }
  if (just !== 'body') add(of('face'));
  for (const [c, r] of snowed) { const one = at.get(`${c},${r}`); if (one) one[2] = snow.fresh; }
  return [...at.values()];
}
// The squares of something around their own middle: { list, c, r, tall }, that middle's column and row and how many rows there are.
export function around(squares) {
  const cs = squares.map(([c]) => c), rs = squares.map(([, r]) => r), c = Math.round((Math.min(...cs) + Math.max(...cs)) / 2), r = Math.round((Math.min(...rs) + Math.max(...rs)) / 2);
  return { list: moved(squares, -c, -r), c, r, tall: Math.max(...rs) - Math.min(...rs) + 1 };
}
// The head alone with the face on it, its middle at (0, 0).
export function headSquares(look, stage = 0) {
  const head = ballsOf(look, stage).at(-1), { carrot } = formOf(look, stage), mid = head.top + (head.tall >> 1);
  return moved([...ballAt(head), ...(carrot === 'lies' ? [] : partSquares(look, 'face', stage))], -head.dc, -mid);
}
// An eye shut, the one away from its carrot: what is drawn over it then, a dash.
export function winkSquares(look, stage = 0, [gx, gy] = AHEAD) {
  const { top, dc } = ballsOf(look, stage).at(-1), { eye, brow } = SIZES[look.size], c = dc - eye * look.face + gx;
  return [[c, top + brow + gy, man.coal], [c - look.face, top + brow + gy, man.coal]];
}

// A picture of some squares, in the screen's own pixels for squares of `s` page pixels: { canvas, x, y, wide, high, dpr }: its upper left corner as seen from the middle
// of square [0, 0]'s column and from that square's upper edge (`from`: from its middle, for what turns), and its size, in page pixels. `good()`: whether it can still be used, on this screen and
// after the browser has lost pictures; `again()` makes the same one anew.
let lost = 0;                                             // how often the browser has lost them
keeps(() => { lost++; });
// (Of no squares it is none: without a size a browser wouldn't draw it but throw.)
const NOTHING = { canvas: null, x: 0, y: 0, wide: 0, high: 0, good: () => true, again: () => NOTHING };
export function pictureOf(squares, s, from = 0) {
  if (!squares.length) return NOTHING;
  const dpr = globalThis.devicePixelRatio || 1, cs = squares.map(([c]) => c), rs = squares.map(([, r]) => r), left = Math.min(...cs) - 1, top = Math.min(...rs) - 1;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), at = k => Math.round(k * s * dpr);
  canvas.width = at(Math.max(...cs) + 2 - left); canvas.height = at(Math.max(...rs) + 2 - top);
  for (const [c, r, color] of squares) { ctx.fillStyle = color; ctx.fillRect(at(c - left), at(r - top), at(c + 1 - left) - at(c - left), at(r + 1 - top) - at(r - top)); }
  const since = lost;
  return { canvas, x: -at(-left) / dpr - 0.5 * s, y: -at(-top) / dpr - from * s, wide: canvas.width / dpr, high: canvas.height / dpr, good: () => since === lost && dpr === (globalThis.devicePixelRatio || 1), again: () => pictureOf(squares, s, from) };
}
// The last `most` pictures there were a need for: shelf(key, make) gives the one of that key, made anew when there is none or it can't be used any more.
export function createShelf(most) {
  const all = new Map();
  return function shelf(key, make) {
    let picture = all.get(key);
    if (picture) all.delete(key);                          // (so that the first there is the one not needed for longest)
    if (!picture?.good()) picture = make();
    if (all.size >= most) all.delete(all.keys().next().value);
    all.set(key, picture);
    return picture;
  };
}
// It at (x, y), turned by `rot` around that.
export function stamp({ canvas, x: left, y: top, wide, high }, x, y, rot = 0) {
  if (!canvas) return;
  const { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = !!rot;
  if (!rot) ctx.drawImage(canvas, Math.round(x + left), Math.round(y + top), wide, high);
  else {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(rot);
    ctx.drawImage(canvas, left, top, wide, high);
  }
  ctx.restore();
}
