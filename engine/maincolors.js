// A companion's main colors: which letters of its palette it wears most. For anything that should
// match it: things it builds, throws or unpacks. Letters, not colors, so look.color('@' + letter)
// recolors them along with it in every skin.
//
// It's a guess from the drawing: the main color as the design names it (or the one drawn most), the
// one worn most that clearly differs from it, and the most colorful one that differs from both. Of
// its clothes first, where the design says which letters those are ("paint"), and never of its eyes.

import { apart, toLab } from './color.js';
import { armDrawings, differ, eachArm, RIGHT_COLORS } from './arms.js';

const UNLIKE = 0.12;             // how far apart two of them are at least (OKLab)
const colorful = hex => { const [, a, b] = toLab(hex); return Math.hypot(a, b); };

const known = new WeakMap();
// { main, second, bright }: letters for look.color(); second and bright are undefined in a design
// that's all in one color.
export function mainColors(design) {
  if (!known.has(design)) known.set(design, design.body.kind === 'art' ? guess(design) : { main: 'main' });
  return known.get(design);
}

function guess({ body, plan }) {
  const { art, eyes, paint, arms, legs } = body, palette = { ...body.palette }, much = {}, first = {};
  const eye = new Set(Object.entries(eyes?.closed || {}).flat()), worn = k => (!paint || paint.includes(k) || paint.includes(RIGHT_COLORS[k]) ? 1 : 0);
  // By color: several letters can have the same one. What it wears and its skin count apart, and so do the head and
  // the rest of a player skin that is all one hide (without a "paint").
  const count = (letter, n = 1, of = worn(letter)) => {
    if (!palette[letter] || eye.has(letter)) return;
    const k = first[of + palette[letter]] ??= letter;
    much[k] = (much[k] || 0) + n;
  };
  // Drawings are lists of rows; the legs' can also be a list of drawings, one for each leg.
  const head = plan === 'player' && !paint ? arms.row : 0;
  [art, armDrawings(arms), legs?.art, legs?.artR].flat(Infinity).forEach((row, r) => { for (const k of row || '') count(k, 1, r < head ? 'head' : worn(k)); });
  // Limbs in one color only: '@arms' and '@legs', and '@armsR' where the right arm has another color.
  const limb = (k, { color, width, length }, n) => { if (color) { palette[k] = color; count(k, n * (width || 1) * (length || 1)); } };
  if (differ(arms)) {
    for (const arm of eachArm(arms)) if (!arm.rows) limb(arm.color === arms.color ? 'arms' : 'armsR', { ...arms, ...(arm.which === 'R' && arms.right), color: arm.color }, 1);
  } else if (arms && !arms.art) limb('arms', arms, 2);
  if (legs && !legs.art) limb('legs', legs, legs.cols?.length || 2);
  const byMuch = Object.keys(much).sort((a, b) => much[b] - much[a]), main = body.main || byMuch[0];
  const unlike = (k, ...others) => others.every(o => !o || apart(palette[k], palette[o]) > UNLIKE);
  const second = byMuch.filter(k => unlike(k, main)).sort((a, b) => worn(b) - worn(a) || much[b] - much[a])[0];
  const bright = byMuch.filter(k => unlike(k, main, second)).sort((a, b) => colorful(palette[b]) - colorful(palette[a]))[0];
  return { main, second, bright };
}
