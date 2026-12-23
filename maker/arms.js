// A companion's two arms, each by itself: taken apart, changed one by one and put together again as a design says them
// (engine/arms.js). Pure, like everything that makes a design.
//
//   apart(arms) → { left, right }      each with its own fields only: { row, at, width, length, sleeve, color, hand, rest, lift };
//                                      null where there is none (both, where there are no ready arms at all)
//   together(arms, left, right)        "arms" with these two in place of its own (it can have none yet): what both have, the
//                                      left one's (or the one there is), and "right" with what the right one has different,
//                                      or "only". With neither: { how: "none" }
//   alone(arms, "left" | "right")      the same arms with just that one; none, when that one isn't there
//   asideOf(arms, place)               ready arms as the side view has them: like in front, but with a place of their own
//                                      ("row", "at"), which is that of the one that is seen there
import { armOf, eachArm } from '../engine/arms.js';

const OWN = ['row', 'at', 'width', 'length', 'sleeve', 'color', 'hand', 'rest', 'lift'], THIN = ['row', 'at', 'color'];   // (thin ones have no size)
const USUAL = { at: 0, width: 2, length: 4, sleeve: 2, rest: 'side', lift: false };
const NONE = { how: 'none' };
const isThere = arms => !!arms && (arms.how ?? 'added') === 'added' && arms.style !== 'none';
const own = (arm, { style }) => Object.fromEntries((style === 'block' ? OWN : THIN).filter(key => arm[key] !== undefined).map(key => [key, arm[key]]));

export function apart(arms) {
  const all = Object.fromEntries((isThere(arms) ? eachArm(arms) : []).map(arm => [arm.which, own(arm, arms)]));
  return { left: all.L ?? null, right: all.R ?? null };
}
// alike: false when they have different drawings. (Then "right" is there, if only empty: each is seen from its own side.)
export function together({ right: _, only: __, ...arms }, left, right, { alike = true } = {}) {
  if (!left && !right) return NONE;
  const shared = Object.fromEntries(Object.entries(arms).filter(([key]) => !OWN.includes(key)));
  const value = (arm, key) => arm[key] ?? USUAL[key], both = left && right, differs = both ? OWN.filter(key => value(left, key) !== value(right, key)) : [];
  return { ...shared, ...Object.fromEntries(Object.entries(left ?? right).filter(([key, is]) => is !== USUAL[key] || key === 'width' || key === 'length')),
    ...(both && (differs.length || !alike) && { right: Object.fromEntries(differs.map(key => [key, value(right, key)])) }), ...(!both && { only: left ? 'left' : 'right' }) };
}
export function alone(arms, which) {
  const { left, right } = apart(arms), { art, artR, ...rest } = arms ?? {};
  if (!(which === 'left' ? left : right)) return NONE;
  const { rows } = armOf(arms, which === 'left' ? 'L' : 'R');
  return { ...together(rest, which === 'left' ? left : null, which === 'right' ? right : null), ...(rows && { art: rows }) };
}
export function asideOf(ready, place) {
  if (!isThere(ready)) return NONE;
  const { row, at, right, ...arms } = ready, { row: _, at: __, ...size } = right ?? {};
  return { ...arms, ...place, ...(right && { right: size }) };
}
