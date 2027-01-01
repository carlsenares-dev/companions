// The place of a speech bubble that has to be read (a `hint`: speech.js). Only the snowball and the desktop app ask for one, so the website's script has nothing of this file (web/build.mjs).
import { env, clamp } from './core.js';

// Where a hint goes that is w by h font pixels: { u, x, y, way }. The first of these that is all on the screen and covers neither
// the speaker (its box b) nor `thing` (what it is about, or null): `over` its head; over it, but to the side `away` from the
// thing; over `both`; on its `other` side; `beyond` the thing. The way it went in the frame before (`last`) comes first, so that
// it doesn't jump about. `u`: how large a font pixel is on the screen, `tail`: how far the bubble's tail reaches out (font pixels).
export function hintAt(b, thing, { w, h }, { last = null, tail, u, width = env.W, height = env.H }) {
  const W = w * u, H = h * u, reach = tail * u, headX = (b.l + b.r) / 2, high = b.t - H - reach;
  const side = thing ? Math.sign((thing.l + thing.r) / 2 - headX) || 1 : width - b.r > b.l ? -1 : 1;      // which one the thing is on
  const over = clamp(headX - W / 2, 2, Math.max(2, width - W - 2)), level = clamp(b.t, 2, Math.max(2, height - H - 2));
  const beside = (to, l, r) => [to > 0 ? r + reach : l - reach - W, level];
  const ways = [['over', [over, high]], ['other', beside(-side, b.l, b.r)]];
  if (thing) {
    const aside = side > 0 ? Math.min(over, thing.l - W - u) : Math.max(over, thing.r + u), reaches = headX >= aside + 3 * u && headX <= aside + W - 3 * u;      // (its tail, to the head)
    ways.splice(1, 0, ...(reaches ? [['away', [aside, high]]] : []), ['both', [over, Math.min(b.t, thing.t) - H - reach]]);
    ways.push(['beyond', beside(side, Math.min(b.l, thing.l), Math.max(b.r, thing.r))]);
  }
  ways.sort((one, two) => (two[0] === last) - (one[0] === last));
  // (A little higher over the thing than it has to be, or it would have to go as soon as the speaker breathes out.)
  const covers = (x, y, o, more = 0) => x < o.r && x + W > o.l && y < o.b && y + H + more > o.t;
  const found = ways.find(([way, [x, y]]) => x >= 2 && x + W <= width - 2 && y >= 2 && y + H <= height - 2 && !covers(x, y, b) && !(thing && covers(x, y, thing, way === last ? 0 : reach)));
  return found ? { u, way: found[0], x: Math.round(found[1][0]), y: Math.round(found[1][1]) } : { u, way: null };
}
