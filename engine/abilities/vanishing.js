// A cat that comes and goes by pieces (the Cheshire Cat): its tail, its body, its head, its ears, its eyes and its
// grin, each of them there, gone or anything in between, and each where it likes to be. Here is all of that drawn,
// for its moves (grinstays, grinlast, grinbite, grinsleep, allmad). Not an ability itself.
//
//   const cat = inPieces(me), [it] = cat.list;               // a prop; me itself isn't seen meanwhile
//   await vanish(g, it, 2600);                               // from the end of the tail on; the grin stays
//   it.off.grin.x = 5; it.jaw = 2;                           // the grin goes about, and opens
//   await appear(g, it, 900);
//   cat.done();                                              // as it was
//
// Its pieces go by the letters of its drawing (T U tail, B b C q body, E p ears, Y eyes, W t G grin, the rest its head).

import { clockNow } from '../clock.js';
import { env, animate, clamp, hash } from '../core.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { designOf, drawTurned } from './weapons.js';
import { eyeSquares, liftOf, mouthOf } from './anybody.js';

export const PIECES = ['tail', 'body', 'head', 'ears', 'eyes', 'grin'];
const OF = { T: 'tail', U: 'tail', B: 'body', b: 'body', C: 'body', q: 'body', E: 'ears', p: 'ears', Y: 'eyes', W: 'grin', t: 'grin', G: 'grin' };
const LEFT = -6, H = 14;                   // its drawing's first column from its middle, and its height with its legs
const EYES = { rows: [2, 7], cols: [[0, 4], [6, 10]] };      // where its pupils can be
export const GRIN = { x: -0.5, y: -6, w: 11, h: 4 };         // the middle of its grin from its feet, and its size (its pixels)

const pieceOf = (c, r, tag) => {
  if (tag[0] === '@') return OF[tag[1]] || (r >= H - 2 ? 'body' : 'head');
  return r >= EYES.rows[0] && r <= EYES.rows[1] && EYES.cols.some(([a, b]) => c >= a && c <= b) ? 'eyes' : 'ears';   // (a hat goes with its ears)
};
// How late a square of a piece goes, 0 (last) to 1 (first): the tail from its end, the body from the side of the tail, the head from outside in.
const lateness = {
  tail: (c, r) => (11 - r) / 10, body: c => c / 11, head: (c, r) => Math.hypot(c - 5, (r - 7) * 1.3) / 9,
  ears: (c, r) => (3 - r) / 4, eyes: (c, r) => (r - 2) / 5, grin: c => Math.abs(c - 5) / 6,
};
const SHADES = [1, 0.66, 0.33];            // a square goes in steps

// Its grin's squares round its own middle, its jaws `open` rows apart, dark inside. A flatter one, three rows high, is as wide.
export function grinPx(open = 0, flat = false) {
  const up = [flat ? 'G.........G' : 'GW.......WG', 'GWtWtWtWtWG'], low = flat ? ['.GGGGGGGGG.'] : ['.GWtWtWtWG.', '..GGGGGGG..'], n = Math.round(open);
  const gap = Array.from({ length: n }, (_, k) => (k >= n - 2 && n > 2 ? 'GGGnnnnnGGG' : 'GGGGGGGGGGG')), rows = [...up, ...gap, ...low], top = -2 - Math.floor(n / 2);
  return rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 5, r + top, '@' + ch]])));
}

// Where its grin goes in somebody else's face, as they stand there now: its middle on screen, how it is turned, its size, and whether
// it is the flat one. Around their mouth, as much lower as it takes for their eyes to stay free, and flat where there isn't that much
// room above their feet.
export function grinIn(F) {
  const s = F.s, lift = liftOf(F), eyes = eyeSquares(F), q = mouthOf(Object.assign(Object.create(F), { rot: 0 })), middle = (q.x - F.x) / s - 0.5, low = F.shapes.normal.bh > 8 ? 1.6 : 0;   // (under the eyes of one with room for it there)
  const from = Math.round((q.y - F.y - lift) / s + low - 2), last = Math.min(-1, (F.rig?.bottom ?? -2) + 1);
  const hides = (px, top) => px.some(([c, r]) => eyes.some(e => e[1] === top + 2 + r && Math.abs(e[0] - c - middle) < 0.75));
  const fits = [false, true].flatMap(flat => { const px = grinPx(0, flat), rows = flat ? 3 : 4; return Array.from({ length: Math.max(0, last - rows + 2 - from) }, (_, k) => ({ top: from + k, flat })).filter(({ top }) => !hides(px, top)); });
  const { top, flat } = fits[0] || { top: Math.max(from, last - 2), flat: true }, x = q.x - F.x, y = (top + 2) * s, cos = Math.cos(F.rot), sin = Math.sin(F.rot);
  return { x: F.x + x * cos - y * sin, y: F.y + lift + x * sin + y * cos, rot: F.rot, s, flat };
}

export function inPieces(me, n = 1) {
  // It itself is still there (it can be clicked, and speaks), only not seen meanwhile. A light on it from elsewhere (a
  // blow in a duel) falls on its pieces.
  let light = null;
  const unseen = c => (props.has(cat) ? '#00000000' : c), hide = () => { if (me.tint !== unseen) { light = me.tint; me.tint = unseen; } };
  // Each: show (how much of each piece is there, 0..1), off (where a piece is from its place: x, y, its pixels, and rot),
  // jaw (how far its grin is open), at() and s (where it stands and its scale: its own, unless said), bare: without its
  // grin its face is only fur, eyes: a look of its own, alpha. grin: { flat, s } while that is in somebody else's face (grinIn).
  const one = () => ({ show: Object.fromEntries(PIECES.map(k => [k, 1])), off: Object.fromEntries(PIECES.map(k => [k, { x: 0, y: 0, rot: 0 }])), jaw: 0, at: null, s: null, bare: false, eyes: null, alpha: 1, grin: null });
  const list = Array.from({ length: n }, one);
  const cat = { kind: 'cheshire', owner: me, list, drawFront(now) {
    hide();
    const look = me.evil ? evilLook(me.design, me.look) : me.look, design = designOf(me), ctx = env.ctx;
    for (const it of list) {
      const rig = buildCompanion(design, { ...me.pose, variant: it.bare ? 'noface' : null, legs: 'stand', sit: false, nod: 0, breath: false, eyes: it.eyes || me.pose.eyes,
        outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...me.shapes.normal }, now);
      const s = it.s ?? me.s, { x, y } = it.at?.() ?? { x: me.x, y: me.y - me.jump }, shades = new Map();
      for (const q of rig.px) {
        const c = q[0] - LEFT, r = q[1] + H, piece = pieceOf(c, r, q[2]), left = it.show[piece];
        if (piece === 'grin' || left <= 0) continue;
        const late = 0.72 * clamp(lateness[piece](c, r), 0, 1) + 0.18 * hash(c, r, 5), a = left >= 1 ? 1 : (left - late) / 0.12;
        if (a <= 0) continue;
        const shade = SHADES[a >= 1 ? 0 : a > 0.5 ? 1 : 2], key = `${piece} ${shade}`;
        if (!shades.has(key)) shades.set(key, { piece, shade, px: [] });
        shades.get(key).px.push(q);
      }
      const put = (px, piece, alpha) => {
        const { x: dx, y: dy, rot } = it.off[piece];
        ctx.globalAlpha = alpha * it.alpha * me.alpha;
        if (rot) drawTurned(px.map(([c, r, tag, ink]) => [c + 1, r + 9, tag, ink]), x + (dx + GRIN.x) * s, y + (dy - 8.5) * s, s, rot, look, now);
        else blit(px, x + dx * s, y + dy * s, s, now, look, light);
      };
      for (const { piece, shade, px } of shades.values()) put(px, piece, shade);
      if (it.show.grin > 0) {
        const { x: dx, y: dy, rot } = it.off.grin, { flat, s: size = s } = it.grin || {}, px = grinPx(it.jaw, flat);
        ctx.globalAlpha = it.show.grin * it.alpha * me.alpha;
        const gx = x + (GRIN.x + dx) * s, gy = y + (GRIN.y + dy) * s;
        if (rot) drawTurned(px, gx, gy, size, rot, look, now); else blit(px, gx - size / 2, gy, size, now, look, light);
      }
      ctx.globalAlpha = 1;
    }
  } };
  cat.done = () => { props.delete(cat); if (me.tint === unseen) me.tint = null; };
  props.add(cat);
  hide();
  return cat;
}

// "It vanished quite slowly, beginning with the end of the tail, and ending with the grin": how much of it is gone, 0..1
// (1: all but the grin). Two of them can share it, one going as the other comes.
const WHEN = { tail: [0, 0.32], body: [0.24, 0.52], head: [0.46, 0.8], ears: [0.6, 0.82], eyes: [0.86, 1] };
export function goneBy(it, v) {
  for (const [piece, [a, b]] of Object.entries(WHEN)) it.show[piece] = 1 - clamp((v - a) / (b - a), 0, 1);
}
export const vanish = (g, it, ms) => animate(ms, g, t => goneBy(it, t));
export const appear = (g, it, ms) => animate(ms, g, t => goneBy(it, 1 - t));

// Its grin's teeth chatter: how far it's open at `ms` into it.
export const chatter = (ms, each = 130, open = 2) => (Math.floor(ms / each) % 2 ? open : 0);
