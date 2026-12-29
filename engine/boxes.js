// Rectangles on the screen: { l, t, r, b } each.
export const meet = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
export const around = (a, b) => ({ l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) });
export const grown = ({ l, t, r, b }, by) => ({ l: l - by, t: t - by, r: r + by, b: b + by });
// What is left of a box without what lies in these, however they overlap: boxes beside each other, none over another.
export function without(box, holes) {
  let left = [box];
  for (const h of holes) left = left.flatMap(q => (meet(q, h) ? beside(q, h) : [q]));
  return left;
}
function beside({ l, t, r, b }, h) {
  const top = Math.max(t, h.t), bottom = Math.min(b, h.b);
  return [{ l, t, r, b: top }, { l, t: bottom, r, b }, { l, t: top, r: h.l, b: bottom }, { l: h.r, t: top, r, b: bottom }].filter(q => q.l < q.r && q.t < q.b);
}
