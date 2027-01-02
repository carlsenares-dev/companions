// Where each square of one picture of an animation is in another one: an eye that is one row lower in a hop, a leg two columns
// further in a walk. It goes by what is around a square, since nobody writes down where one went.
//
//   placesIn(from, to)     the rows of two pictures of one size -> for each square of the first (row by row) the number of the same
//                          one in the second, or -1: it isn't there, or nobody can tell which it is
//
// Every step from the one picture to the other is tried. How well one fits a square is how much is alike close around it, further
// around it, and a little in the whole picture, because most of a companion moves together. A square goes to the best one, and
// only when that one would have come back to it: so no two go to the same place, and nothing is done twice where the one picture
// has a row more. Only squares with one letter are ever the same, and an empty one is found by what stands beside it.
// Of 15,000 strokes on the pictures of all companions' beginnings 93 of 100 were at just the right squares in another picture, and
// 4 more at all but the squares at their edge. Most of the others were on a row that isn't there in the other one, or on what an arm
// hides. tools/same-squares.test.mjs has the hops, where each square's way is known.
//
// Known limit. An arm that is raised in the one picture and hangs in the other is found only in part, so a stroke on it colors
// about half of it there. That is 1.8 of 100 strokes. Nothing is colored where it doesn't belong.
const ACROSS = 6, DOWN = 10;                                   // how far one can have moved, in columns and in rows
const CLOSE = 2, FAR = 6, WHOLE = 0.5, NOTHING = 0.3;          // how many squares around it are close, and which count, too; how much the whole picture counts, and an empty square on an empty one
const SHORT = 0.002;                                           // (of two that fit equally well the shorter step)

export function placesIn(from, to) {
  const w = from[0].length, h = from.length, n = w * h, a = from.join(''), b = to.join('');
  const best = new Float32Array(n).fill(-Infinity), goes = new Int32Array(n).fill(-1), back = new Float32Array(n).fill(-Infinity), comes = new Int32Array(n).fill(-1);
  const sum = new Float64Array((w + 1) * (h + 1)), fits = new Float32Array(n);   // sum: of all of `fits` over and left of a corner
  const around = (c, r, far) => {
    const left = Math.max(0, c - far), right = Math.min(w, c + far + 1), top = Math.max(0, r - far) * (w + 1), bottom = Math.min(h, r + far + 1) * (w + 1);
    return (sum[bottom + right] - sum[top + right] - sum[bottom + left] + sum[top + left]) / (2 * far + 1) ** 2;
  };
  for (let dr = -DOWN; dr <= DOWN; dr++) for (let dc = -ACROSS; dc <= ACROSS; dc++) {
    let all = 0, colored = 0;
    for (let r = 0, i = 0; r < h; r++) for (let c = 0, row = 0; c < w; c++, i++) {
      const x = c + dc, y = r + dr, one = a[i], other = x < 0 || y < 0 || x >= w || y >= h ? '.' : b[y * w + x], fit = one !== other ? -1 : one === '.' ? NOTHING : 1;
      fits[i] = fit; row += fit;
      if (one !== '.' || other !== '.') { all += fit; colored++; }
      sum[(r + 1) * (w + 1) + c + 1] = sum[r * (w + 1) + c + 1] + row;
    }
    const whole = colored ? WHOLE * all / colored - SHORT * Math.hypot(dc, dr) : 0;
    for (let r = Math.max(0, -dr); r < Math.min(h, h - dr); r++) for (let c = Math.max(0, -dc); c < Math.min(w, w - dc); c++) {
      const i = r * w + c, j = i + dr * w + dc;
      if (fits[i] < 0) continue;
      const score = around(c, r, CLOSE) + around(c, r, FAR) + whole;
      if (score > best[i]) { best[i] = score; goes[i] = j; }
      if (score > back[j]) { back[j] = score; comes[j] = i; }
    }
  }
  return goes.map((j, i) => (j >= 0 && comes[j] === i ? j : -1));
}
