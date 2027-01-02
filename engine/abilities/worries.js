// The number on a badge's belly (Unread). It's drawn in the badge's own pixels: 7 by 5 of them, each
// with a letter of its own, lit or not (pose.swap in rig.js), so it goes along with every move and
// every skin. By itself it creeps up very slowly from nothing to a few, and that's where it stays:
// it makes no fuss about it. Its moves count it up and down, and can show something else there: a
// smile when there's nothing left, a check mark, a moon. Its design's "reads" keeps it the right way
// round when the drawing is mirrored. Not an ability itself.

import { clockNow } from '../clock.js';
import { pulse } from '../companion.js';

const CELLS = '0123456789acdfghijkmnopqstuvxyzABCD';     // its pixels, 7 to a row
const EVERY = 45000, FEW = 5;    // one more every so often (ms), up to this many on its own
export const LOTS = 10;          // from here on it says "9+"

const DIGITS = ['###/#.#/#.#/#.#/###', '.#./##./.#./.#./###', '###/..#/###/#../###', '###/..#/###/..#/###', '#.#/#.#/###/..#/..#',
  '###/#../###/..#/###', '###/#../###/#.#/###', '###/..#/..#/.#./.#.', '###/#.#/###/#.#/###', '###/#.#/###/..#/###'];
const SIGNS = {
  smile: '......./#.....#/#.....#/.#...#./..###..',
  check: '......#/.....#./#...#../.#.#.../..#....',
  moon: '..###../.###.../.##..../.###.../..###..',
  none: '......./......./......./......./.......',
};
const wide = d => d.split('/').map(r => `..${r}..`).join('/');
const PLUS = ['....', '..#.', '.###', '..#.', '....'];
const pictures = { ...SIGNS, [LOTS]: DIGITS[9].split('/').map((r, k) => r + PLUS[k]).join('/') };
DIGITS.forEach((d, n) => { pictures[n] = wide(d); });

// The letters that show a picture ("N" lit, "R" its body).
const letters = {};
export function lettersFor(name, dim) {
  const key = `${name}${dim ? '-' : ''}`;
  if (letters[key]) return letters[key];
  const px = pictures[name].split('/').join(''), out = dim ? { R: 'r', P: 'r', l: 'r' } : {};
  [...CELLS].forEach((ch, i) => { out[ch] = px[i] === '#' ? 'N' : dim ? 'r' : 'R'; });
  return (letters[key] = out);
}

// Its worries, shown on its belly from the first move on that asks.
export function worriesOf(me) {
  if (!me.worries) {
    me.worries = { n: 1, at: clockNow(), sign: null, dim: false };
    me.pose.swap = () => { const w = me.worries; return lettersFor(w.sign ?? count(me), w.dim); };
  }
  return me.worries;
}
// How many it has now: it creeps up to a few on its own.
export function count(me) {
  const w = me.worries || worriesOf(me);
  return w.n >= FEW ? w.n : Math.min(FEW, w.n + Math.floor((clockNow() - w.at) / EVERY));
}
// So many from now on, with a little start as the number turns.
export function setCount(me, n, { quiet = false } = {}) {
  Object.assign(worriesOf(me), { n: Math.max(0, Math.min(LOTS, n)), at: clockNow(), sign: null });
  if (!quiet) pulse(me, 'stretch');
}
// A sign instead of the number ('smile', 'check', 'moon', 'none'), or null: the number again.
export function showSign(me, sign, { dim = false } = {}) { Object.assign(worriesOf(me), { sign, dim }); }

// Nothing left: a smile where the number was, and its eyes shut with relief.
export function relieved(me, on = true) {
  if (on) setCount(me, 0, { quiet: true });
  showSign(me, on ? 'smile' : null);
  me.pose.variant = on ? 'bliss' : null;
}
