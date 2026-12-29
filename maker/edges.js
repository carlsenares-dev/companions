// The edges of a drawing's paper, shared by companions and animations.
// Find which edges can move and place the pixels in the new paper.
export const EDGES = ['left', 'top', 'right', 'bottom'];

export const sizeWith = ([w, h], { left = 0, top = 0, right = 0, bottom = 0 }) => [w + left + right, h + top + bottom];

export function rowsIn(art, [w, h], [dx, dy]) {
  if (!dx && !dy && art.length === h && art[0].length === w) return art;
  return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => art[r - dy]?.[c - dx] ?? '.').join(''));
}

export function coloredLines(art, edge, n) {
  const w = art[0].length, h = art.length;
  const line = {
    left: i => art.some(row => row[i] !== '.'),
    top: i => /[^.]/.test(art[i]),
    right: i => art.some(row => row[w - 1 - i] !== '.'),
    bottom: i => /[^.]/.test(art[h - 1 - i]),
  }[edge];
  return Array.from({ length: n }, (_, i) => line(i)).filter(Boolean).length;
}

// The clear space at each edge, over every picture and any other boxes that occupy it.
export function clearEdges(arts, boxes = []) {
  const [first] = arts, w = first[0].length, h = first.length, clear = [w, h, w, h];
  const hold = (left, top, right, bottom) => {
    const gaps = [left, top, w - 1 - right, h - 1 - bottom];
    for (let i = 0; i < clear.length; i++) clear[i] = Math.min(clear[i], Math.max(0, gaps[i]));
  };
  for (const art of arts) art.forEach((row, r) => {
    const left = row.search(/[^.]/);
    if (left >= 0) hold(left, r, row.search(/\.*$/) - 1, r);
  });
  for (const box of boxes) hold(...box);
  return clear;
}

// At most two on each edge. Share space between opposite edges, then give
// an odd square to the right or bottom. Animation sides always go together.
function across(room, first, last, paired) {
  first = Math.min(2, first);
  last = Math.min(2, last);
  if (paired) {
    const n = Math.min(Math.floor(room / 2), first, last);
    return [n, n];
  }
  const a = Math.min(first, Math.max(Math.floor(room / 2), room - last));
  return [a, Math.min(last, room - a)];
}

export function roomStep([w, h], [wide, high], { grow, animation = false, clear = [2, 2, 2, 2] }) {
  const [l, t, r, b] = clear;
  const [left, right] = across(Math.max(0, grow ? wide - w : w - wide), l, r, animation);
  const [top, bottom] = across(Math.max(0, grow ? high - h : h - high), t, animation ? 0 : b, false);
  const sign = grow ? 1 : -1;
  return left || top || right || bottom
    ? { left: left && sign * left, top: top && sign * top, right: right && sign * right, bottom: bottom && sign * bottom }
    : null;
}
