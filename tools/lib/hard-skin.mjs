// A player skin that is one pattern all over, for tests of maker/flashes.js: { width, height, data } as decodePng gives it.
//   checked('check')                          a check of single squares, black and white
//   checked('rows', ['#ff0000', '#000000'])   or 'columns': stripes one square wide
//   checked('rows', two, { only: 'top' })     only where its shirt is, the rest is plain
//   checked('top', [legs, shirt])             a plain shirt and plain trousers
// Only the first layer of a figure's parts is painted, and all else is see-through, as in a skin's file: one that is filled up to its
// corners is a picture, no skin (looksLikeSkin in maker/skin/read.js).
const WHICH = { check: (i, j) => (i + j) % 2, rows: (i, j) => j % 2, columns: i => i % 2, top: (i, j) => Number(isTop(i, j)) };
const isTop = (i, j) => (j >= 16 && j < 32 && i >= 16) || (j >= 48 && i >= 32), PLAIN = '#6b4a2b';
const PARTS = [[0, 0, 8, 8, 8], [16, 16, 8, 12, 4], [40, 16, 4, 12, 4], [32, 48, 4, 12, 4], [0, 16, 4, 12, 4], [16, 48, 4, 12, 4]];   // where each lies, and how wide, high and deep it is
const isPart = (i, j) => PARTS.some(([u, v, w, h, d]) => (j < v + d ? j >= v && i >= u + d && i < u + d + 2 * w : j < v + d + h && i >= u && i < u + 2 * (w + d)));

export function checked(pattern, two = ['#000000', '#ffffff'], { only } = {}) {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const color = only === 'top' && !isTop(i, j) ? PLAIN : two[WHICH[pattern](i, j)];
    data.set([...[1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16)), isPart(i, j) ? 255 : 0], (j * 64 + i) * 4);
  }
  return { width: 64, height: 64, data };
}
