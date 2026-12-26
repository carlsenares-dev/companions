// Paint as somebody might put it on a drawing, for measuring how well it is carried over: a stripe two rows high, a face
// and spots. Each is rows of letters in the drawing's size ("." where nothing is painted), for rows of letters.
const empty = letter => letter === '.' || letter === ' ';
const FACE = [[-3, 0], [-3, 1], [3, 0], [3, 1], [-2, 4], [-1, 4], [0, 4], [1, 4], [2, 4]];   // two eyes and a mouth, from its middle

function painted(rows, letter, of) {
  const squares = rows.flatMap((row, r) => [...row].flatMap((ch, c) => (empty(ch) ? [] : [{ c, r }])));
  if (!squares.length) return rows.map(row => '.'.repeat(row.length));
  const top = squares[0].r, high = squares.at(-1).r - top + 1, middle = squares.map(s => s.c).sort((a, b) => a - b)[Math.floor((squares.length - 1) / 2)];
  const test = of({ top, high, middle });
  return rows.map((row, r) => [...row].map((ch, c) => (!empty(ch) && test(c, r) ? letter : '.')).join(''));
}
export const STANDARD = {
  stripe: rows => painted(rows, 'p', ({ top, high }) => { const belt = top + Math.round(high * 0.66); return (c, r) => r === belt || r === belt + 1; }),
  spots: rows => painted(rows, 'b', ({ top }) => (c, r) => (r - top) % 5 < 2 && (c + 3 * Math.floor((r - top) / 5)) % 6 < 2),
  face: rows => painted(rows, 'k', ({ top, high, middle }) => { const eyes = top + Math.round(high * 0.3); return (c, r) => FACE.some(([x, y]) => c === middle + x && r === eyes + y); }),
};
export const STANDARD_COLORS = { p: '#ff2fa0', b: '#00b7ff', k: '#101418' };

// All three on one drawing, a later one over those before it.
export const allStandard = rows => Object.values(STANDARD).map(paint => paint(rows)).reduce((under, over) => under.map((row, r) => [...row].map((ch, c) => (over[r][c] === '.' ? ch : over[r][c])).join('')));
