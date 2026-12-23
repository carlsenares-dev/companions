// A companion's two arms, each by itself: taken apart, changed one by one and put together again as a design says them
// (engine/arms.js). Pure, like everything that makes a design.
//
//   apart(arms) → { left, right }      each with its own fields only: { row, at, width, length, sleeve, color, hand, rest, lift };
//                                      null where there is none (both, where there are no ready arms at all)
//   inCommon(arms)                     what is said of both at once: "how", "style", "swing", their drawings
//   together(arms, left, right)        "arms" with these two in place of its own (it can have none yet): what both have, the
//                                      left one's (or the one there is), and "right" with what the right one has different,
//                                      or "only". With neither: { how: "none" }
//   alone(arms, "left" | "right")      the same arms with just that one; none, when that one isn't there
//   paired(one, other)                 two that are alone put together, a left one and a right one, each with all it has. What
//                                      both have in common is said by the first
//   turnedOver(arms)                   each on the other side with all it has; one alone is the other one then
//   asideOf(arms, place)               ready arms as the side view has them: like in front, but with a place of their own
//                                      ("row", "at"), which is that of the one that is seen there
import { armOf, eachArm } from '../engine/arms.js';
import { same } from '../engine/made-source.js';

const OWN = ['row', 'at', 'width', 'length', 'sleeve', 'color', 'hand', 'rest', 'lift'], THIN = ['row', 'at', 'color'];   // (thin ones have no size)
const USUAL = { at: 0, width: 2, length: 4, sleeve: 2, rest: 'side', lift: false };
const NONE = { how: 'none' };
const isThere = arms => !!arms && (arms.how ?? 'added') === 'added' && arms.style !== 'none';
const own = (arm, { style }) => Object.fromEntries((style === 'block' ? OWN : THIN).filter(key => arm[key] !== undefined).map(key => [key, arm[key]]));

export const inCommon = ({ right, only, ...arms }) => Object.fromEntries(Object.entries(arms).filter(([key]) => !OWN.includes(key)));
export function apart(arms) {
  const all = Object.fromEntries((isThere(arms) ? eachArm(arms) : []).map(arm => [arm.which, own(arm, arms)]));
  return { left: all.L ?? null, right: all.R ?? null };
}
// alike: false when they have different drawings. (Then "right" is there, if only empty: each is seen from its own side.)
export function together(arms, left, right, { alike = true } = {}) {
  if (!left && !right) return NONE;
  const value = (arm, key) => arm[key] ?? USUAL[key], both = left && right, differs = both ? OWN.filter(key => value(left, key) !== value(right, key)) : [];
  return { ...inCommon(arms), ...Object.fromEntries(Object.entries(left ?? right).filter(([key, is]) => is !== USUAL[key] || key === 'width' || key === 'length')),
    ...(both && (differs.length || !alike) && { right: Object.fromEntries(differs.map(key => [key, value(right, key)])) }), ...(!both && { only: left ? 'left' : 'right' }) };
}
export function alone(arms, which) {
  const { left, right } = apart(arms), { art, artR, ...rest } = arms ?? {};
  if (!(which === 'left' ? left : right)) return NONE;
  const { rows } = armOf(arms, which === 'left' ? 'L' : 'R');
  return { ...together(rest, which === 'left' ? left : null, which === 'right' ? right : null), ...(rows && { art: rows }) };
}
// (Only the first one's drawing may be shorter than the arm, whose last row goes on then.)
const asLong = (rows, { length = USUAL.length }) => (rows?.length ? [...rows, ...Array(Math.max(0, length - rows.length)).fill(rows.at(-1))] : rows);
export function paired(one, other) {
  const [left, right] = one.only === 'left' ? [one, other] : [other, one], { art, ...shared } = one, alike = same(left.art, right.art);
  return { ...together(shared, apart(left).left, apart(right).right, { alike }), ...(left.art && { art: left.art }), ...(!alike && { artR: asLong(right.art, right) }) };
}
export function turnedOver(arms) {
  if (!isThere(arms)) return NONE;
  if (arms.only) return { ...arms, only: arms.only === 'left' ? 'right' : 'left' };
  const { left, right } = apart(arms), { art, artR, side, ...rest } = arms, [first, second] = ['L', 'R'].map(which => armOf(arms, which).rows);
  // (An arm painted for the side view is as large there as it was: that is said against the first one, which is another now.)
  const aside = arms.sideArt && Object.entries(own(armOf(arms, 'side'), arms)).filter(([key, is]) => (key !== 'row' && key !== 'at' ? is !== (right[key] ?? USUAL[key]) : side?.[key] !== undefined));
  return { ...together(rest, right, left, { alike: !arms.right }), ...(second && { art: second }), ...(first && first !== second && { artR: asLong(first, left) }), ...(aside?.length ? { side: Object.fromEntries(aside) } : side && { side }) };
}
export function asideOf(ready, place) {
  if (!isThere(ready)) return NONE;
  const { row, at, right, ...arms } = ready, { row: _, at: __, ...size } = right ?? {};
  return { ...arms, ...place, ...(right && { right: size }) };
}
