// What a snowman (snowman.js) looks like: two or three lumpy balls like the snowball's (balllook.js), each sunk a little into the one below, coal eyes and a coal
// smile, a carrot to the side it faces, coal buttons, twigs for arms, a scarf and a hat in its builders' colors. No two need to be the same: which hat, how its arms
// are, whether it has buttons and how its carrot sits goes by chance (dressFor). It melts in pictures: 0 is all of it, the last of STAGES a hat on a little heap.
//
// Everything is squares, [column, row, color]: column 0 is its middle one, row -1 the lowest, which stands on the ground. It faces right; one that faces left is the
// mirror image of that. Its own colors are `man` in snow.js, the snow's are the snowball's.
import { env, pick, chance } from '../core.js';
import { mixHex, blendHex } from '../color.js';
import { SNOW_WEATHER } from './snow.js';
import { ballSquares } from './balllook.js';
import { keeps } from '../lost.js';

const { colors } = SNOW_WEATHER, { man } = colors;

// The hats, their lowest row on the head's top one. m: its color, d: darker, l: lighter, the others as in `own` (a color, or one of those three).
const HATS = {
  top: { rows: ['..lmmmd..', '..lmmmd..', '..bbbbb..', 'lmmmmmmmd'], own: { b: man.band } },
  bobble: { rows: ['...lll...', '...lll...', '..lmmmd..', '.lmmmmmd.', 'lwlwlwlwl'], own: { w: 'm' } },
  bucket: { rows: ['..hhhhh..', '..lmmmd..', '..lmmmd..', '.lmmmmmd.', '.hhhhhhh.'], own: { h: man.tin } },
  pot: { rows: ['....p....', '...pyp...', '....p....', '...gg....', '.lmmmmmd.', '..ddddd..', '..lmmmd..'], own: { p: man.petal, y: man.band, g: man.leaf } },
};
// What it wears besides its balls, in the order it is put on.
export const DRESS = ['face', 'buttons', 'scarf', 'arms', 'hat'];

// How one is dressed: `scarf` and `cap` are the colors of those (no scarf: null), `alone`: built by one, of two balls, face: 1 looking right, -1 left, `carrot`: how
// many rows its tip is askew.
export const dressFor = ({ scarf = null, cap, alone = false, face = 1 }) => ({ alone, face, scarf, cap, hat: pick(Object.keys(HATS)), arms: pick(['up', 'down']), buttons: chance(0.75), carrot: pick([0, 0, 1, -1]) });

// The balls from the lowest up: how many squares across, and by how many rows each is sunk into the one below (the lowest: into the ground, at the end of its days).
// Then what else changes as it melts: how far the hat has slid down over its eyes, the carrot (it `hangs`, then `lies` there), its arms (`droop`, then `lie` there)
// and in the end which is the only thing left of it all.
const TALL = [
  { balls: [13, 9, 9], sunk: [0, 4, 4] },
  { balls: [13, 9, 9], sunk: [0, 6, 5], hat: 1, carrot: 'hangs' },
  { balls: [13, 9, 9], sunk: [1, 6, 6], hat: 3, carrot: 'hangs', arms: 'droop' },
  { balls: [11, 9, 7], sunk: [1, 6, 4], hat: 3, carrot: 'hangs', arms: 'droop' },
  { balls: [11, 7], sunk: [2, 3], hat: 3, carrot: 'lies', arms: 'droop' },
  { balls: [11, 7], sunk: [4, 5], hat: 3, carrot: 'lies', arms: 'lie' },
  { balls: [11], sunk: [6], hat: 2, carrot: 'lies', arms: 'lie' },
  { balls: [9], sunk: [6], hat: 1, only: 'hat' },
];
const SMALL = [
  { balls: [11, 9], sunk: [0, 3] },
  { balls: [11, 9], sunk: [0, 5], hat: 1, carrot: 'hangs' },
  { balls: [11, 9], sunk: [2, 5], hat: 3, carrot: 'hangs', arms: 'droop' },
  { balls: [11, 7], sunk: [2, 4], hat: 3, carrot: 'hangs', arms: 'droop' },
  { balls: [11, 7], sunk: [4, 4], hat: 3, carrot: 'lies', arms: 'droop' },
  { balls: [9, 7], sunk: [4, 5], hat: 3, carrot: 'lies', arms: 'lie' },
  { balls: [11], sunk: [7], hat: 2, carrot: 'lies', arms: 'lie' },
  { balls: [9], sunk: [6], hat: 1, only: 'hat' },
];
export const STAGES = TALL.length;
const formOf = ({ alone }, stage) => (alone ? SMALL : TALL)[stage];

// Its balls: [{ across, top, bottom }], rows from the ground up, `n` of them (all, if not said).
export function ballsOf(look, stage = 0, n = 3) {
  const { balls, sunk } = formOf(look, stage);
  let foot = 0;
  return balls.slice(0, n).map((across, i) => { const bottom = foot + sunk[i]; foot = bottom - across; return { across, top: foot, bottom }; });
}
// How many squares high it is, without its hat.
export const heightOf = (look, stage = 0) => -ballsOf(look, stage).at(-1).top;

const shades = color => ({ m: color, d: mixHex(color, 0.76), l: blendHex(color, '#FFFFFF', 0.4) });
const row = (from, to, r, color) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, r, color]);
const moved = (list, dc, dr) => list.map(([c, r, color]) => [c + dc, r + dr, color]);
const mirrored = list => list.map(([c, r, color]) => [-c, r, color]);

// Each thing it wears, where that is at this stage.
const parts = {
  face(look, { carrot }, balls) {
    const { top } = balls.at(-1), e = top + (balls.at(-1).across > 7 ? 2 : 1), [bright, dark] = man.carrot, tip = look.carrot;
    const eyes = [-1, 2].flatMap(c => [[c, e, man.coal], [c, e + 1, man.coal]]), smile = [[-2, e + 3, man.coal], [-1, e + 4, man.coal], [0, e + 4, man.coal]];
    if (carrot === 'lies') return [...row(6, 8, -1, bright), [9, -1, dark], [6, -2, bright], [7, -2, dark]];
    if (carrot === 'hangs') return [...eyes, ...smile, [1, e + 2, bright], [2, e + 2, bright], [2, e + 3, bright], [3, e + 3, bright], [3, e + 4, bright], [3, e + 5, dark]];
    return [...eyes, ...smile, ...row(1, 3, e + 2, bright), [4, e + 2 + Math.min(0, tip), bright], [5, e + 2 + tip, dark], ...row(1, 3, e + 3, dark)];
  },
  buttons(look, form, balls) {
    if (!look.buttons || balls.length < 2) return [];
    const { top } = balls[0], { bottom } = balls.at(-1);
    return (look.alone ? [bottom + 1, bottom + 3, bottom + 5] : [bottom + 2, bottom + 4, top + 7]).filter((r, i, all) => r < -1 && !(r - all[i - 1] < 2)).map(r => [1, r, man.coal]);
  },
  scarf(look, form, balls) {
    if (!look.scarf) return [];
    const { m, d, l } = shades(look.scarf), n = balls.length < 2 ? -2 : (balls[2] ?? balls[1]).bottom - 1, end = r => [[-3, r, m], [-2, r, d]];
    if (balls.length < 2) return [...row(-9, -6, -1, m), [-10, -1, l], [-5, -1, d]];
    return [...row(-4, 1, n, m), ...row(2, 4, n, d), ...row(-3, -2, n + 1, m), ...row(-1, 3, n + 1, d), ...end(n + 2), ...end(n + 3), [-3, n + 4, l], [-2, n + 4, l]];
  },
  arms(look, { arms }, balls) {
    if (arms === 'lie') return [...row(-13, -8, -1, man.twig), [-12, -2, man.twig]];
    const ball = balls[look.alone || balls.length < 3 ? 0 : 1], half = (ball.across + 1) / 2, a = ball.top + 5, up = arms !== 'droop' && look.arms === 'up' ? -1 : 1;
    const one = (arms === 'droop' ? [[0, 0], [1, 1], [1, 2], [2, 3], [2, 4], [3, 4]] : [[0, 0], [1, 1], [2, 2], [3, 3], [4, 3], [3, 4]]).map(([c, r]) => [half + c, a + up * r, man.twig]);
    return [...one, ...mirrored(one)].filter(([, r]) => r < 0);
  },
  hat: (look, { hat = 0 }, balls) => moved(hatSquares(look), 0, balls.at(-1).top + hat),
};
// The row its hat stands on.
export const hatRow = (look, stage = 0) => ballsOf(look, stage).at(-1).top + (formOf(look, stage).hat ?? 0);
function hatSquares({ hat, cap }) {
  const { rows, own } = HATS[hat], its = shades(cap);
  return rows.flatMap((line, r) => [...line].flatMap((k, c) => (k === '.' ? [] : [[c - (line.length >> 1), r - rows.length + 1, its[own[k]] ?? own[k] ?? its[k]]])));
}
const turned = ({ face }, list) => (face < 0 ? mirrored(list) : list);
export const partSquares = (look, part, stage = 0) => turned(look, parts[part](look, formOf(look, stage), ballsOf(look, stage)));
const ballAt = ({ across, top }) => moved(ballSquares(across, colors), -(across >> 1), top);

// All of it but its hat, from behind to the front: `n` balls, and of its dress what `has(part)` says. `snowed`: squares that snow lies on, [column, row]. (What is
// in the ground isn't there.)
export function manSquares(look, stage = 0, { n = 3, has = () => true, snowed = [] } = {}) {
  const { only = null } = formOf(look, stage), of = part => (has(part) && !only ? partSquares(look, part, stage) : []), at = new Map();
  for (const [c, r, color] of [...of('arms'), ...ballsOf(look, stage, n).flatMap(ballAt), ...of('buttons'), ...of('scarf'), ...of('face')]) if (r < 0) at.set(`${c},${r}`, [c, r, color]);
  for (const [c, r] of snowed) { const one = at.get(`${c},${r}`); if (one) one[2] = at.has(`${c},${r - 1}`) ? colors.shade : colors.top; }
  return [...at.values()];
}
// The squares of something around their own middle: { list, c, r }, that middle's column and row.
export function around(squares) {
  const cs = squares.map(([c]) => c), rs = squares.map(([, r]) => r), c = Math.round((Math.min(...cs) + Math.max(...cs)) / 2), r = Math.round((Math.min(...rs) + Math.max(...rs)) / 2);
  return { list: moved(squares, -c, -r), c, r };
}
// A ball alone, its middle at (0, 0), and the head with the face on it.
export const loneBall = across => moved(ballSquares(across, colors), -(across >> 1), -(across >> 1));
export function headSquares(look, stage = 0) {
  const head = ballsOf(look, stage).at(-1), { carrot } = formOf(look, stage), mid = head.top + (head.across >> 1);
  return moved([...ballAt(head), ...(carrot === 'lies' ? [] : partSquares(look, 'face', stage))], 0, -mid);
}
// The eye on the side it faces, shut: what is drawn over it then.
export function winkSquares(look, stage = 0) {
  const e = ballsOf(look, stage).at(-1).top + 2;
  return turned(look, [[2, e, colors.body], [1, e + 1, man.coal], [2, e + 1, man.coal], [3, e + 1, man.coal]]);
}

// A picture of some squares, in the screen's own pixels for squares of `s` page pixels: { canvas, x, y, wide, high, dpr }: its upper left corner as seen from the middle
// of square [0, 0]'s column and from that square's upper edge (`from`: from its middle, for what turns), and its size, in page pixels. `good()`: whether it can still be used, on this screen and
// after the browser has lost pictures; `again()` makes the same one anew.
let lost = 0;                                             // how often the browser has lost them
keeps(() => { lost++; });
export function pictureOf(squares, s, from = 0) {
  const dpr = globalThis.devicePixelRatio || 1, cs = squares.map(([c]) => c), rs = squares.map(([, r]) => r), left = Math.min(...cs) - 1, top = Math.min(...rs) - 1;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), at = k => Math.round(k * s * dpr);
  canvas.width = at(Math.max(...cs) + 2 - left); canvas.height = at(Math.max(...rs) + 2 - top);
  for (const [c, r, color] of squares) { ctx.fillStyle = color; ctx.fillRect(at(c - left), at(r - top), at(c + 1 - left) - at(c - left), at(r + 1 - top) - at(r - top)); }
  const since = lost;
  return { canvas, x: (left - 0.5) * s, y: (top - from) * s, wide: canvas.width / dpr, high: canvas.height / dpr, good: () => since === lost && dpr === (globalThis.devicePixelRatio || 1), again: () => pictureOf(squares, s, from) };
}
// It at (x, y), turned by `rot` around that, and pressed down to `tall` of its height.
export function stamp({ canvas, x: left, y: top, wide, high }, x, y, rot = 0, tall = 1) {
  const { ctx } = env, plain = !rot && tall === 1;
  ctx.save();
  ctx.imageSmoothingEnabled = !plain;
  if (plain) ctx.drawImage(canvas, Math.round(x + left), Math.round(y + top), wide, high);
  else {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(rot); ctx.scale(1, tall);
    ctx.drawImage(canvas, left, top, wide, high);
  }
  ctx.restore();
}
