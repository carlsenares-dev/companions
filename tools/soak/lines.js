// Telling a line of the page again, and whether it was really gone, for scroll-page.js. (On its own because this part
// needs no page: tools/soak-scroll.test.mjs.)
// What a line needs to be a place, in a companion's pixels: this wide, with this much above it, and for legs that hang
// down from a line's end (free() in web/page-world.js).
const BODY = 18, LEGS = 3;
export const TALL = 16;
const NEAR = 6;                          // px between two places that are the same

// 'w12:t0' is the end of the first line of element 12: its kind is 't' (others: 'h', 'top', 'top:inR').
export const isLine = id => /^w\d+:/.test(id ?? '');
export const kindOf = id => id.replace(/^w\d+:/, '').replace(/\d+$/, '');
// Whether two lines ({ id, x1, x2, y }, measured on the page: scrolling taken out) are one and the same to somebody who
// looks at the page, whatever their ids.
export const sameLine = (a, b) => kindOf(a.id) === kindOf(b.id) && Math.abs(a.y - b.y) <= NEAR
  && Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) >= Math.min(a.x2 - a.x1, b.x2 - b.x1) / 2;
// Whether an element looked the same both times ({ tag, text, w, h }, or nothing when it wasn't on the page), or two do.
export const unchanged = (a, b) => !!a && !!b && a.tag === b.tag && a.text === b.text && Math.abs(a.w - b.w) <= 0.5 && Math.abs(a.h - b.h) <= 0.5;

// Why a place isn't one: outside what shows of the page (`clip`: { l, t, r, b }, the screen above the floor and inside
// every scroll box around it), or under one of the bars that stay while the page scrolls. Null when it is one.
export function hiddenBy({ id, x1, y, s }, clip, bars = []) {
  const bottom = y + (kindOf(id) === 't' ? LEGS * s : 0);
  if (y - TALL * s < clip.t + 1 || y > clip.b - 1 || x1 < clip.l || x1 + BODY * s > clip.r + 1) return 'scrolled out';
  if (bars.some(b => b.r > x1 && b.l < x1 + BODY * s && b.b > y - TALL * s && b.t < bottom)) return 'under a bar';
  return null;
}
// Whether the same things lay around a line both times: what overlaps its place and the room over it, as lists of
// [element, x, y, w, h] with places relative to the line's own element.
export const sameAround = (a, b) => a.length === b.length && a.every(([el, ...at]) => {
  const other = b.find(([q]) => q === el);
  return !!other && at.every((v, i) => Math.abs(v - other[i + 1]) <= 0.5);
});
// The line is there within the second, under its own id or another: was it there all along? `was`: its element when the
// line was last seen, `then` and `now`: the element it is in now, when the move ended and today; `hidden`: hiddenBy() for
// the moment the move ended; `around`: sameAround() (when something moved into the room over it and away again, there was
// no place meanwhile). The page alone decides, never what the world said of it.
export function sort({ was, then, now, hidden, around, sameId }) {
  if (!then) return { right: 'taken out by the page' };                 // (put back, or a new one in its place)
  if (!sameId && !unchanged(was, then)) return { right: 'something else in its place' };
  if (!unchanged(then, now)) return { right: 'changed by the page' };
  if (hidden) return { right: hidden };
  if (!around) return { right: 'something moved into its room' };
  if (!sameId) return { wrong: 'another id' };
  return { wrong: unchanged(was, then) ? 'missing for a moment' : 'missing for a moment after its text changed' };
}
