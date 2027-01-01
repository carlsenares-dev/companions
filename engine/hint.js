// The place of a speech bubble that has to be read (a `hint`: speech.js), and the button of one that stays until it's clicked. Only the
// snowball and the desktop app ask for one, so the website's script has nothing of this file (web/build.mjs).
import { env, clamp } from './core.js';
import { drawText, reach, textWidth } from './pixelfont.js';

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

// The place of a hint with a button, which is to be read and clicked in its own time. Where it has no room its letters get smaller, down to
// `least`, and stay so. While the speaker only breathes it stays where it was in the frame before (`last`).
export function stayAt(b, box, { last = null, least, u, tail, width = env.W, height = env.H }) {
  // (A breath is a pixel of the speaker, and up to (tail - 1) * u it's out of the tail's way.)
  const near = side => Math.abs(b[side] - last.by[side]) <= Math.max(env.S, (tail - 1) * last.u);
  if (last?.way && last.width === width && last.height === height && ['l', 't', 'r', 'b'].every(near)) return last;
  let at = null;
  for (let size = Math.min(u, last?.u ?? u); size >= least && !at?.way; size--) at = hintAt(b, null, box, { last: last?.way, tail, u: size, width, height });
  return { ...at, by: { ...b }, width, height };
}

// ---------- the button ----------
const SIDE = 5, ABOVE = 3, GAP = 4;         // font pixels: beside its word, over and under it, and up to the text above
const BLUE = '#2F6FD6', DOWN = '#1E4A96', WORD = '#FFFFFF';

// A bubble's box (layout in speech.js) with room for a button under the text, in the middle.
export function withButton(box, text) {
  const { up, down } = reach(text), width = textWidth(text) + 2 * SIDE, height = up + 5 + down + 2 * ABOVE, w = Math.max(box.w, width + 2 * SIDE);
  return { ...box, w, h: box.h + GAP + height + 1, button: { text, x: Math.floor((w - width) / 2), y: box.h - 3 + GAP, width, height, word: ABOVE + up } };
}
// at: where the bubble's corner is, and how large a font pixel is (drawBubble). Its corners are rounded like the bubble's.
export function drawButton({ text, x, y, width, height, word }, at, isDown, ctx = env.ctx) {
  const { u } = at, left = at.x + x * u, top = at.y + y * u;
  ctx.fillStyle = isDown ? DOWN : BLUE;
  ctx.fillRect(left + u, top, (width - 2) * u, height * u);
  ctx.fillRect(left, top + u, u, (height - 2) * u); ctx.fillRect(left + (width - 1) * u, top + u, u, (height - 2) * u);
  drawText(ctx, text, left + SIDE * u, top + word * u, u, WORD);
}
