// Finds out which square of one drawing is which square of another drawing of the same companion (asleep,
// a wing up, smaller, or drawn anew), and carries painted squares over. It only moves paint and counts:
// what is done with a drawing that fits badly is decided by whoever asks. Pure, and nothing given to it is
// changed.
//
// Drawings are rows of letters, as in a design ("." is an empty square), up to 48 x 48. Paint ("ink") is rows
// of the same size: a letter where somebody painted, "." elsewhere.
//
//   matchOf(from, to)            which square of `from` each square of `to` is
//   carry(from, ink, to, match)  the ink for `to`, and how much of it found its place
//   likeness(a, b)               how much of two drawings is the same, without any paint: 0 to 1
//
// How a square is found: first the move of the whole drawing that puts most squares on their own letter;
// then for each square the move after which its surroundings look most like they did, where the move of the
// whole drawing and the moves of its neighbors count for more; last, areas of one letter that were painted
// as a whole are painted as a whole. A mirrored or turned drawing isn't recognized as one.
//
// Everything compared is a whole number and every tie has a fixed order, so the same drawings give the same
// result everywhere. tools/carry-check.mjs measures the rule on the companions' own skins.

const SIDE = 48;                        // a drawing's width and height at most
const REACH = 9;                        // how far anything may have moved, to every side
const MOVES = 24;                       // how many moves each square chooses from
const ROUNDS = 3;                       // how often each square asks its neighbors again

// How alike the surroundings are goes from 0 to ALIKE. Its size keeps everything below a whole number.
const ALIKE = 42000;
const WHOLE = 5040;                     // the move of the whole drawing counts for that much more,
const FAR = 168;                        // any other for that much less with each square it is away from that one,
const PULL = 21000;                     // and a move that all neighbors have for that much more (some of them: a part)

const isEmpty = code => code === 46 || code === 32;   // "." and " ", as in rig.js

// A drawing's letters as numbers, row by row, 0 for an empty square.
function read(rows) {
  const h = rows.length, w = h ? rows[0].length : 0;
  if (!w) throw new RangeError('A drawing without squares.');
  if (w > SIDE || h > SIDE) throw new RangeError(`A drawing of ${w} x ${h} squares: ${SIDE} x ${SIDE} at most.`);
  const letters = new Uint16Array(w * h);
  let squares = 0;
  for (let r = 0, at = 0; r < h; r++) {
    if (rows[r].length !== w) throw new RangeError(`Row ${r} of a drawing has ${rows[r].length} squares, the first one ${w}.`);
    for (let c = 0; c < w; c++, at++) {
      const code = rows[r].charCodeAt(c);
      if (!isEmpty(code)) { letters[at] = code; squares++; }
    }
  }
  return { w, h, letters, squares };
}

// ---------- the surroundings of a square ----------
// They are the 5 x 5 squares around it. Each counts 120 / (1 + columns + rows away), or half of that where both
// drawings are empty; 120 can be divided by all of these. A square is `strong` after a move when over 4/5 of its
// surroundings are the same as before.
const weightOf = (x, y) => 120 / (1 + Math.abs(x) + Math.abs(y));
const ALL = 1016;                       // all 25 together

// Both drawings lie on grids of the same width, so a move is one number: how far it is from a square's place in
// `from` to its place in `to`. EDGE empty squares around them are enough for every move and its surroundings.
const EDGE = REACH + 2;
function gridOf({ w, h, letters }, wide, high) {
  const grid = new Uint16Array(wide * high);
  for (let r = 0; r < h; r++) grid.set(letters.subarray(r * w, (r + 1) * w), (r + EDGE) * wide + EDGE);
  return grid;
}

// Every move up to REACH with its `hits`, the squares of `to` that lie on their own letter after it, and how many
// of them are strong. Two ways to the same numbers. The first takes every two squares with the same letter:
// quick when a drawing has many letters.
const SPAN = 2 * REACH + 1;
function movesByLetters(A, B, from, to, wide) {
  const places = new Map(), hits = new Int32Array(SPAN * SPAN), strong = new Int32Array(SPAN * SPAN);
  A.letters.forEach((letter, at) => { if (letter) { if (!places.has(letter)) places.set(letter, []); places.get(letter).push(at); } });
  const near = [];                                                       // the nearest first: they decide soonest
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x || y) near.push({ step: y * wide + x, weight: weightOf(x, y) });
  near.sort((a, b) => b.weight - a.weight);
  const steps = Int32Array.from(near, n => n.step), weights = Int32Array.from(near, n => n.weight);
  for (let r = 0; r < B.h; r++) for (let c = 0; c < B.w; c++) {
    const same = places.get(B.letters[r * B.w + c]);
    if (!same) continue;
    const p = (r + EDGE) * wide + c + EDGE;
    for (let k = 0; k < same.length; k++) {
      const column = same[k] % A.w, row = (same[k] - column) / A.w, x = c - column, y = r - row;
      if (x < -REACH || x > REACH || y < -REACH || y > REACH) continue;
      const q = (row + EDGE) * wide + column + EDGE, move = (y + REACH) * SPAN + x + REACH;
      let off = 0;                                                       // five times what is different, plus what is empty
      for (let i = 0; i < 24 && off < ALL; i++) {
        const letter = to[p + steps[i]];
        if (letter !== from[q + steps[i]]) off += 5 * weights[i]; else if (letter === 0) off += weights[i] / 2;
      }
      hits[move]++;
      if (off < ALL) strong[move]++;
    }
  }
  return Array.from(hits, (n, i) => ({ x: i % SPAN - REACH, y: Math.floor(i / SPAN) - REACH, hits: n, strong: strong[i] }));
}

// The other goes through the whole drawing for each move, whatever is in it, five squares of a row at a time, two
// bits for each: 0 the same letter, 1 empty in both, 2 different. ROW_SUMS[rows away] has for each such five the
// weights of the empty ones, and those of the different ones from bit 12 on.
const ROW_SUMS = [0, 1, 2].map(y => Int32Array.from({ length: 4 ** 5 }, (_, five) => {
  let sum = 0;
  for (let x = -2; x <= 2; x++) {
    const square = (five >> (2 * (x + 2))) & 3;
    sum += square === 0 ? 0 : square === 1 ? weightOf(x, y) / 2 : weightOf(x, y) << 12;
  }
  return sum;
}));
const empties = sum => sum & 4095, differences = sum => sum >> 12;

// Writes the sum of its five ROW_SUMS into `sums` for each square of `to`, or -1 where its letter isn't there.
// fives: room for w x (h + 4) numbers.
function compare({ w, h }, from, to, wide, x, y, sums, fives) {
  const [same, next, last] = ROW_SUMS, move = y * wide + x;
  for (let r = -2, at = 0; r < h + 2; r++) {
    let p = (r + EDGE) * wide + EDGE - 2, five = 0;
    for (let c = -4; c < w; c++, p++) {
      const letter = to[p];
      five = ((five << 2) | (letter !== from[p - move] ? 2 : letter === 0 ? 1 : 0)) & 1023;
      if (c >= 0) fives[at++] = five;                                    // (column c and two to each side)
    }
  }
  let hits = 0, strong = 0;
  for (let at = 0, mid = 2 * w; at < w * h; at++, mid++) {
    if ((fives[mid] >> 4) & 3) { sums[at] = -1; continue; }
    const sum = last[fives[mid - 2 * w]] + next[fives[mid - w]] + same[fives[mid]] + next[fives[mid + w]] + last[fives[mid + 2 * w]];
    sums[at] = sum;
    hits++;
    if (5 * differences(sum) + empties(sum) < ALL) strong++;
  }
  return { x, y, hits, strong };
}
// Such a sum as a number from 0 to ALIKE.
const alikeOf = sum => (sum < 0 ? 0 : Math.floor(ALIKE * (ALL - empties(sum) - differences(sum)) / (ALL - empties(sum))));

// ---------- which square is which ----------

// How many pairs of squares have the same letter, one of each drawing.
function pairsOf(A, B) {
  const counts = new Map();
  for (const letter of A.letters) if (letter) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  return B.letters.reduce((sum, letter) => sum + (counts.get(letter) ?? 0), 0);
}

// For each square of `to` its place in `from` as a number, row * width + column, or -1.
export function matchOf(from, to) {
  const A = read(from), B = read(to), { w, h } = B, size = w * h;
  const wide = Math.max(A.w, w) + 2 * EDGE, high = Math.max(A.h, h) + 2 * EDGE, before = gridOf(A, wide, high), after = gridOf(B, wide, high);
  const sums = new Int32Array(size), fives = new Uint16Array(w * (h + 4)), lookAt = (x, y) => compare(B, before, after, wide, x, y, sums, fives);

  // The moves to choose from: the one that puts most squares on their own letter, and those with most strong
  // ones. (Sorting keeps the order of those that are equal in everything.)
  let moves = [];
  if (pairsOf(A, B) < 40 * size) moves = movesByLetters(A, B, before, after, wide);
  else for (let y = -REACH; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) moves.push(lookAt(x, y));
  const length = move => Math.abs(move.x) + Math.abs(move.y);
  const whole = moves.reduce((best, move) => (100 * (move.hits - best.hits) > length(move) - length(best) ? move : best));
  const away = move => Math.abs(move.x - whole.x) + Math.abs(move.y - whole.y);
  const others = moves.filter(move => move !== whole && move.hits).sort((a, b) => b.strong - a.strong || away(a) - away(b));
  const chosen = [whole, ...others.slice(0, MOVES - 1)], count = chosen.length;

  // How alike each square's surroundings are after each of them, and what counts for each move everywhere.
  const alike = new Uint16Array(size * count), extra = Int32Array.from(chosen, move => (move === whole ? WHOLE : 0) - FAR * away(move));
  chosen.forEach(({ x, y }, i) => {
    lookAt(x, y);
    for (let at = 0; at < size; at++) if (sums[at] >= 0) alike[at * count + i] = alikeOf(sums[at]);
  });

  // Each square takes the move after which its surroundings are most alike; then again, now that its neighbors
  // have one too. Where that of the whole drawing does nearly perfectly and no neighbor has another, none of the
  // others can be better.
  const sure = ALIKE - WHOLE;
  let picked = new Int8Array(size).fill(-1);
  const votes = new Int32Array(count);
  for (let round = 0; round <= ROUNDS; round++) {
    const last = picked;
    picked = new Int8Array(size).fill(-1);
    for (let r = 0, at = 0; r < h; r++) for (let c = 0; c < w; c++, at++) {
      if (!B.letters[at]) continue;
      let voters = 0, best = 0;
      votes.fill(0);
      for (let j = Math.max(0, r - 1); j <= r + 1 && j < h; j++) for (let i = Math.max(0, c - 1); i <= c + 1 && i < w; i++) {
        const vote = last[j * w + i];
        if (vote >= 0 && (i !== c || j !== r)) { votes[vote]++; voters++; }
      }
      if (alike[at * count] >= sure && votes[0] === voters) { picked[at] = 0; continue; }
      for (let i = 0; i < count; i++) {
        const own = alike[at * count + i];
        if (own === 0) continue;
        const value = own + extra[i] + (voters ? PULL * votes[i] / voters : 0);
        if (value > best) { best = value; picked[at] = i; }
      }
    }
  }

  // What looks less than 3/5 like it did isn't it.
  const found = new Int16Array(size).fill(-1);
  for (let r = 0, at = 0; r < h; r++) for (let c = 0; c < w; c++, at++) {
    const i = picked[at];
    if (i >= 0 && 5 * alike[at * count + i] >= 3 * ALIKE) found[at] = (r - chosen[i].y) * A.w + c - chosen[i].x;
  }
  return found;
}

// ---------- carrying paint over ----------

// Squares that lie together and have the same number (0 has none), as lists of their places. Paint also
// holds together at its corners.
function piecesOf({ letters, w, h }, corners) {
  const pieces = [], left = letters.slice();
  for (let start = 0; start < left.length; start++) {
    const letter = left[start];
    if (!letter) continue;
    const piece = [start];
    left[start] = 0;
    for (const at of piece) {                                            // (it grows while it's walked through)
      const c = at % w, r = (at - c) / w;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        if ((!corners && x && y) || c + x < 0 || c + x >= w || r + y < 0 || r + y >= h) continue;
        const next = at + y * w + x;
        if (left[next] === letter) { left[next] = 0; piece.push(next); }
      }
    }
    pieces.push(piece);
  }
  return pieces;
}

// from, ink: a drawing and the paint on it. to: the drawing the paint is wanted for. match: matchOf(from, to),
// for whoever keeps it. It has to be of these two drawings: one of others isn't always noticed. Returns
//   ink      the paint for `to`
//   painted  how many squares of `from` are painted (paint on an empty square doesn't count and goes nowhere)
//   landed   how many of those are in the new ink
//   squares  how many squares `to` has
//   placed   how many of those were found in `from`
// A painted piece less than half of which is found is left out: a few of its squares would only be specks. Where a
// drawing got larger, one painted square can become two, and the rest of its area can be painted with it.
export function carry(from, ink, to, match = matchOf(from, to)) {
  const A = read(from), B = read(to), paint = read(ink);
  if (paint.w !== A.w || paint.h !== A.h) throw new RangeError(`Paint of ${paint.w} x ${paint.h} squares on a drawing of ${A.w} x ${A.h}.`);
  if (match.length !== B.letters.length || match.some((place, at) => place !== -1 && !(B.letters[at] && A.letters[place] === B.letters[at]))) {
    throw new RangeError('This match belongs to other drawings.');
  }
  paint.letters.forEach((_, at) => { if (!A.letters[at]) paint.letters[at] = 0; });

  const found = new Uint8Array(A.letters.length);
  for (const place of match) if (place >= 0) found[place] = 1;
  let painted = 0, landed = 0;
  for (const piece of piecesOf(paint, true)) {
    const n = piece.reduce((sum, at) => sum + found[at], 0);
    painted += piece.length;
    if (2 * n < piece.length) for (const at of piece) paint.letters[at] = 0;
    else landed += n;
  }

  const out = Uint16Array.from(match, place => (place >= 0 ? paint.letters[place] : 0));
  // Areas of one letter of which at least 3/10 were found: where at least 4/5 of that has one color, the rest gets it too.
  for (const area of piecesOf(B, false)) {
    const known = area.filter(at => match[at] >= 0), counts = new Map();
    if (known.length === area.length || 10 * known.length < 3 * area.length) continue;
    for (const at of known) counts.set(out[at], (counts.get(out[at]) ?? 0) + 1);
    for (const [letter, n] of counts) if (letter && 5 * n >= 4 * known.length) for (const at of area) if (match[at] < 0) out[at] = letter;
  }

  const rows = Array.from({ length: B.h }, (_, r) => Array.from(out.subarray(r * B.w, (r + 1) * B.w), code => (code ? String.fromCharCode(code) : '.')).join(''));
  return { ink: rows, painted, landed, squares: B.squares, placed: match.reduce((sum, place) => sum + (place >= 0 ? 1 : 0), 0) };
}

// How much of two drawings is the same: the share of the squares of one that are found in the other, looked at
// both ways, and the smaller of the two. 1: every square; also for two empty drawings.
export function likeness(a, b) {
  const share = (from, to) => {
    const { squares } = read(to);
    return squares ? matchOf(from, to).reduce((sum, place) => sum + (place >= 0 ? 1 : 0), 0) / squares : Number(!read(from).squares);
  };
  return Math.min(share(a, b), share(b, a));
}
