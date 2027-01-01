// Chromie's parts for its moves (toomanytabs, guessload, skipstone, closetab): its colored ring turning round its
// face, and the tabs it opens, with a little picture on each. Not an ability itself.

import { env } from '../core.js';
import { rigOf } from '../companion.js';
import { colorOf } from '../pixels.js';
import { blendHex, opaque } from '../color.js';

// ---------- its ring ----------
// Its ring turned `turn` times round (1: once around, clockwise), in twelve steps: its drawings turned by 30, 60 and
// 90 degrees ("turn1" to "turn3" in its design), and a third of the way round each color stands where the next one was.
const LOOKS = [null, 'turn1', 'turn2', 'turn3'], ON = [null, { Y: 'R', G: 'Y', R: 'G' }, { Y: 'G', G: 'R', R: 'Y' }];
export function ringAt(me, turn) {
  const step = ((Math.round(turn * 12) % 12) + 12) % 12;
  me.pose.variant = LOOKS[step % 4];
  me.pose.swap = ON[Math.floor(step / 4)];
}
export const ringHome = me => { me.pose.variant = null; me.pose.swap = null; };

export function blendRing(me, read) {
  const ring = /^@[RGY]$/;
  return (rig, now) => {
    const { step, mix } = read();
    if (!mix) return null;
    const { pose: p } = me, { variant, swap } = p;
    let next;
    try {
      ringAt(me, (step + 1) / 12);
      next = rigOf(me, now);
    } finally { Object.assign(p, { variant, swap }); }
    return rig.layers.map((layer, i) => {
      if (!layer.px) return layer;
      const to = new Map((next.layers[i]?.px ?? []).filter(([, , tag]) => ring.test(tag)).map(cell => [cell[0] + ',' + cell[1], cell]));
      return { ...layer, px: layer.px.map(cell => {
        const [c, r, tag, ink] = cell, other = to.get(c + ',' + r);
        if (!other || !ring.test(tag)) return cell;
        const a = colorOf(tag, c, r, now, me.look, ink), b = colorOf(other[2], c, r, now, me.look, other[3]);
        if (a === b) return cell;
        const alpha = Math.round(opaque(a) + (opaque(b) - opaque(a)) * mix);
        return [c, r, blendHex(a, b, mix) + (alpha === 255 ? '' : alpha.toString(16).padStart(2, '0'))];
      }) };
    });
  };
}
// Its four colors, in the skin it wears.
export const ringColors = me => ['@R', '@Y', '@G', '@B'].map(tag => me.look.color(tag, 0, 0, 0));

// ---------- its tabs ----------
// The pictures on them, 5 by 5: [its main color, its rows, the colors of the letters].
const icon = (rows, ink) => ({ color: ink[0], px: rows.split('/').flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ink[+ch]]]))) });
export const ICONS = [
  icon('0...0/00000/01010/00200/.000.', ['#F08A3C', '#2B2320', '#FFD9C2']),             // a cat
  icon('..1../.222./00000/22222/00000', ['#F48FB1', '#F4B400', '#FFF3E4']),             // a cake
  icon('...../.00../00000/00000/.1.1.', ['#7FB8EE', '#4C88DA']),                         // a cloud
  icon('...0./0.001/00000/0.000/...0.', ['#2F9C95', '#17324A']),                         // a fish
  icon('0.0.0/.111./01110/.111./0.0.0', ['#F4B400', '#FFD54F']),                         // the sun
  icon('.0.0./00000/00000/.000./..0..', ['#E8425A']),                                    // a heart
  icon('.000./01000/00010/.222./.222.', ['#D9534A', '#FFFFFF', '#E8D5B8']),             // a mushroom
  icon('...00/.0000/.0010/.010./1....', ['#4FA25A', '#2F6B3A']),                         // a leaf
  icon('.000./01110/00000/01110/.000.', ['#7A5BC8', '#C3B2F0']),                         // a ball
  icon('...1./..1.1/.0..0/000.0/.0...', ['#C2264B', '#4E7A3A']),                         // cherries
  icon('.00../00.../00.../000.0/.000.', ['#5C6BC0']),                                    // the moon
  icon('.000./00000/11111/22222/00000', ['#D79A4A', '#5DB055', '#B5462F']),             // a burger
];
export const MUSIC = icon('.0000/.0..0/.0..0/00.00/00.00', ['#7B3FE4']);

export const EDGE = '#7C838C', OPEN = '#FFFFFF', SHUT = '#D8DCE2', CROSS = '#5F6368';
export const TAB = 9;                          // how high a tab is, in half pixels
export const half = () => Math.max(1, Math.round(env.S * 0.5));

// One tab on (x, y), the left end of its bottom line, w wide (all on screen), in pixels of u. `open`: the one in
// front; `flip`: its cross on the left, its picture on the right. Down to a sliver only a strip of its picture's color is left. h: how much of it stands (1: all of it).
export function drawTab(ctx, { x, y, w, u, icon: pic, open = false, cross = open, h = 1, flip = false }) {
  const X = Math.round(x), W = Math.max(u, Math.round(x + w) - X), H = Math.round(TAB * h) * u;
  if (H <= 0 || w < 0.5) return;
  const box = (l, t, bw, bh, color) => { ctx.fillStyle = color; ctx.fillRect(X + l, y - H + t, bw, bh); };
  const line = W > 4 * u ? u : Math.max(1, Math.floor(u / 2));
  box(line, 0, W - 2 * line, H, EDGE); box(0, line, W, H - line, EDGE);
  if (W > 2 * line) box(line, line, W - 2 * line, H - line, open ? OPEN : SHUT);
  if (h < 0.8) return;
  if (W >= 9 * u) {
    for (const [c, r, color] of pic.px) box(flip ? W - (7 - c) * u : (2 + c) * u, (2 + r) * u, u, u, color);
    if (cross && W >= 14 * u) for (const [c, r] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) box(flip ? (2 + c) * u : W - (5 - c) * u, (3 + r) * u, u, u, CROSS);
  } else if (W > 2 * line) box(line, 2 * u, W - 2 * line, H - 4 * u, pic.color);
}
