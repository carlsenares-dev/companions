// What the windows in front of an edge leave of the place over it, for the person's own snowballs that lie there (ball.js) or on one another (stacks.js). Such a ball needs as much room as it is large, and takes no
// press over one of those windows, nor close to it, where a person pulls at that. `ledge`: a surface of engine/world.js. All in page pixels.
import { env } from '../core.js';
import * as world from '../world.js';

// Those of them that reach into { l, t, r, b }, as far as that is on the screen.
function inFront(ledge, box) {
  const sky = world.ceiling() ?? 0;
  return world.occludersIn(box).filter(w => {
    const l = Math.max(w.l, box.l, 0), r = Math.min(w.r, box.r, env.W), t = Math.max(w.t, box.t, sky), b = Math.min(w.b, box.b, env.H);
    return l < r && t < b && !world.showsAt(ledge, (l + r) / 2, (t + b) / 2, [w]);
  });
}
export const isFree = (ledge, box) => !inFront(ledge, box).length;
// What is left of a ball's boxes (or null) beside what lies over the windows without being one: asked in every frame, for such a thing comes and goes without a word.
export const besideOver = boxes => (boxes?.some(world.overIn) ? boxes.filter(box => !world.overIn(box)) : boxes);

// The nearest x to that one where something so wide (`half` to each side) and from t to b has room beside them, no further away than `most`; or null.
export function freeNear(ledge, x, half, { t, b }, most) {
  const box = at => ({ l: at - half, t, r: at + half, b });
  return inFront(ledge, { ...box(x), l: x - half - most, r: x + half + most }).flatMap(w => [w.l - half, w.r + half]).filter(at => Math.abs(at - x) <= most && isFree(ledge, box(at)))
    .reduce((best, at) => (best === null || Math.abs(at - x) < Math.abs(best - x) ? at : best), null);
}

// What is left of boxes ({ x, y, width, height }) when they stay `beside` away from each of those windows: of each the largest piece above it, below it or on either side, and none that is less than `least` wide or high.
export function awayFrom(ledge, boxes, beside, least) {
  return boxes.flatMap(({ x, y, width, height }) => {
    let box = { l: x, t: y, r: x + width, b: y + height };
    for (const w of inFront(ledge, { l: x - beside, t: y - beside, r: box.r + beside, b: box.b + beside })) {
      const cuts = [{ ...box, b: Math.min(box.b, w.t - beside) }, { ...box, t: Math.max(box.t, w.b + beside) }, { ...box, r: Math.min(box.r, w.l - beside) }, { ...box, l: Math.max(box.l, w.r + beside) }];
      const size = ({ l, t, r, b }) => Math.max(0, r - l) * Math.max(0, b - t);
      box = cuts.reduce((best, one) => (size(one) > size(best) ? one : best));
    }
    return box.r - box.l >= least && box.b - box.t >= least ? [{ x: box.l, y: box.t, width: box.r - box.l, height: box.b - box.t }] : [];
  });
}
