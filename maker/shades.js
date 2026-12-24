// Comparing and thinning out colors, for whatever turns a picture into a companion's drawing.
// Colors are "#RRGGBB"; how far apart two look is their distance in OKLab (engine/color.js):
// 0.02 can hardly be seen, black to white is 1. Pure: nothing from Node or the browser.

import { fromLab, toLab } from '../engine/color.js';

const labs = new Map();
const lab = hex => { let v = labs.get(hex); if (!v) { if (labs.size > 5000) labs.clear(); labs.set(hex, (v = toLab(hex))); } return v; };
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
export const apart = (a, b) => gap(lab(a), lab(b));

export const mean = list => list.reduce((s, v) => s + v, 0) / (list.length || 1);
// The color a list has most of, close shades counted together.
export const common = list => list.reduce((best, a) => { const n = list.filter(b => apart(a, b) < 0.06).length; return n > best.n ? { n, a } : best; }, { n: 0 }).a;
// The one of a list that is most like all the others, `unlike` saying how far apart two are.
export const typical = (list, unlike) => list.reduce((best, a) => { const d = list.reduce((s, b) => s + unlike(a, b), 0); return d < best.d ? { d, a } : best; }, { d: Infinity }).a;

// Merges the two most alike colors again and again until every pair differs enough to see and at
// most `most` are left. A merged color is the average of its pixels. counts: Map(color -> how many
// pixels have it). Returns Map(old color -> new color).
export function fewerColors(counts, most, alike = 0.015) {
  const groups = [...counts].map(([hex, n]) => ({ lab: lab(hex), n, from: [hex] }));
  while (groups.length > 1) {
    let best = { d: Infinity };
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const d = gap(groups[i].lab, groups[j].lab); if (d < best.d) best = { d, i, j }; }
    if (best.d > alike && groups.length <= most) break;
    const a = groups[best.i], b = groups[best.j], n = a.n + b.n;
    groups[best.i] = { lab: a.lab.map((v, k) => (v * a.n + b.lab[k] * b.n) / n), n, from: [...a.from, ...b.from] };
    groups.splice(best.j, 1);
  }
  const to = new Map();
  for (const g of groups) { const hex = g.from.length === 1 ? g.from[0] : fromLab(g.lab); for (const f of g.from) to.set(f, hex); }
  return to;
}
