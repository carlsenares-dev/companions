// The wax in a wax lamp (Lull): slow blobs in a glass that rise, run into each other and part again. Each is
// a point that pulls; where all of them together pull hard enough, there is wax, so two that come close reach
// out for each other and join, and draw a waist before they part. Only the sums: which square of its glass is
// what. Its drawing's frames come from drift() too, so a move takes over from them without a jump
// (waxwork.js). Not an ability itself.

export const COLS = 15, TOP = 2;                        // its drawing's width, and the glass's first row in it
// The glass, row by row: its first and last column. The outermost squares are the glass itself.
export const SPAN = [[5, 9], [4, 10], [4, 10], [4, 10], [3, 11], [3, 11], [3, 11], [2, 12], [2, 12], [2, 12], [1, 13], [1, 13], [1, 13], [2, 12]];
export const CELLS = SPAN.flatMap(([a, b], i) => Array.from({ length: b - a + 1 }, (_, k) => [a + k, TOP + i]));
// Each square of the glass has a letter of its own in its "live" look, for a move to draw it as it likes.
export const letterOf = i => String.fromCharCode(0x100 + i);
export const LOOP = 9600, FRAMES = 32;                  // ms for one round of its wax, and the frames it's drawn in
export const MID = 7;                                   // its middle column

const SHINE = new Set(['5,4', '4,6', '4,7', '4,8', '3,10']);
// What the glass shows with no wax behind it: darker at the top, lit from below.
export function glassAt(c, r) {
  const [a, b] = SPAN[r - TOP];
  if (SHINE.has(`${c},${r}`)) return 'h';
  if (c === a) return 'g';
  if (c === b) return r < 10 ? 'e' : 'f';
  return r < 6 ? 'a' : r < 10 ? 'b' : r < 13 ? 'c' : 'd';
}
const inside = (c, r) => { const s = SPAN[r - TOP]; return !!s && c > s[0] && c < s[1]; };

const TAU = Math.PI * 2, BEGIN = 2 / 32;              // (it begins with one blob on its own under the cap)
// Where its wax is `ms` into its round. The first blob is the big one with its face on it, the second lies at
// the bottom, over the light; the others go up one side and down the other, through them.
export function drift(ms) {
  const u = (ms / LOOP + BEGIN) % 1, a = TAU * u;
  // (Their way up is narrower at the top, as the glass is.)
  const round = (at, side, wide, high, r) => { const up = Math.cos(TAU * (u + at)); return { x: MID - side * wide * (0.75 + 0.25 * up) * Math.sin(TAU * (u + at)), y: 9.3 + high * up, r }; };
  return [
    { x: MID + 0.5 * Math.sin(a), y: 10.6 + 0.7 * Math.sin(a + 0.9), r: 3.6, w: 1.16 },
    { x: MID - 0.6 * Math.sin(a), y: 17, r: 1.6, w: 2 },
    round(0.42, 1, 3.4, 5.4, 1.45),
    round(0.95, -1, 3.9, 5.2, 1.2),
    round(0.68, 1, 4.2, 5.7, 0.85),
  ];
}

// How hard they all pull at a point (1 and more: wax).
export function pull(blobs, x, y) {
  let sum = 0;
  for (const b of blobs) { const dx = (x - b.x) / (b.w ?? 1), dy = y - b.y; sum += (b.r * b.r / Math.max(0.05, dx * dx + dy * dy)) ** 2; }
  return sum;
}

// Every square of the glass as a letter of its palette: wax (L light, W, D dark) or glass. shape: another way
// for the wax to be, `(c, r) => 0..3` (nothing, dark, plain, light), taken on by as much as `k` says.
export function waxLetters(blobs, shape = null, k = 0) {
  const at = (c, r) => {
    const p = Math.min(2.4, pull(blobs, c, r));
    return shape && k > 0 ? p * (1 - k) + (shape(Math.round(c), Math.round(r)) > 0 ? 2.4 : 0) * k : p;
  };
  return CELLS.map(([c, r]) => {
    if (!inside(c, r) || at(c, r) < 1) return glassAt(c, r);
    const tone = k > 0.6 && shape ? shape(c, r) : 0;
    if (tone) return ['', 'D', 'W', 'L'][tone];
    if (at(c - 0.75, r - 0.9) < 1) return 'L';
    return at(c + 0.5, r + 0.95) < 1 ? 'D' : 'W';
  });
}
// The left column and top row of its two eyes and its mouth's middle, on a blob: `shift` further along when it's turned.
export const faceOn = (b, shift = 0) => {
  const c = Math.round(b.x) + shift, r = Math.round(b.y);
  return { eyes: [[c - 3, r - 1], [c + 2, r - 1]], mouth: [c, r + 1] };
};
