// A player skin that is one pattern all over, for tests of maker/flashes.js: { width, height, data } as decodePng gives it.
//   checked('check')                          a check of single squares, black and white
//   checked('rows', ['#ff0000', '#000000'])   or 'columns': stripes one square wide
//   checked('rows', two, { only: 'top' })     only where its shirt is, the rest is plain
//   checked('top', [legs, shirt])             a plain shirt and plain trousers
const WHICH = { check: (i, j) => (i + j) % 2, rows: (i, j) => j % 2, columns: i => i % 2, top: (i, j) => Number(isTop(i, j)) };
const isTop = (i, j) => (j >= 16 && j < 32 && i >= 16) || (j >= 48 && i >= 32), PLAIN = '#6b4a2b';

export function checked(pattern, two = ['#000000', '#ffffff'], { only } = {}) {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const isOuter = (j < 16 && i >= 32) || (j >= 32 && j < 48) || (j >= 48 && (i < 16 || i >= 48)), color = only === 'top' && !isTop(i, j) ? PLAIN : two[WHICH[pattern](i, j)];
    data.set([...[1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16)), isOuter ? 0 : 255], (j * 64 + i) * 4);
  }
  return { width: 64, height: 64, data };
}
