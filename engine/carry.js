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
// and for the steps of an idle animation, where no painted square may come and go:
//   matchInPlace(from, to)       which square is which by where it is, for steps whose letters don't say it
//   strays(from, to, match)      where the squares belong that weren't found, by where their surroundings went
//   nearest(from, to, match)     and the squares next to that, for those with no such place
//   carryAll(from, ink, to, match)   carry, with all of these: whatever is painted, some of it is in every step
//   sameOutline(a, b)            whether two drawings have their squares in the same places, whatever their letters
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
// What compare counts, and nothing else, without a question at any square: in a drawing in which hardly a square is like the one
// beside it no answer can be guessed, and asking takes three times as long there. (n >>> 31 is 1 for any n below 0.)
// OFF_SUMS: five times what is different plus what is empty, and in the square's own row ALL more where its letter isn't there.
const OFF_SUMS = ROW_SUMS.map((sums, y) => sums.map((sum, five) => 5 * differences(sum) + empties(sum) + (y === 0 && ((five >> 4) & 3) ? ALL : 0)));
function countAt({ w, h }, from, to, wide, x, y, fives) {
  const [same, next, last] = OFF_SUMS, move = y * wide + x, size = w * h, two = 2 * w, three = 3 * w, four = 4 * w;
  for (let r = -2, at = 0; r < h + 2; r++) {
    let p = (r + EDGE) * wide + EDGE - 2, five = 0;
    for (let c = -4; c < w; c++, p++) {
      const letter = to[p], isOther = -(letter ^ from[p - move]) >>> 31;
      five = ((five << 2) | (isOther << 1) | (((letter - 1) >>> 31) & (isOther ^ 1))) & 1023;
      if (c >= 0) fives[at++] = five;
    }
  }
  let hits = 0, strong = 0;
  for (let at = 0; at < size; at++) {
    const own = fives[at + two];
    hits += (((own >> 4) & 3) - 1) >>> 31;
    strong += (last[fives[at]] + next[fives[at + w]] + same[own] + next[fives[at + three]] + last[fives[at + four]] - ALL) >>> 31;
  }
  return { x, y, hits, strong };
}
const isRestless = ({ letters, w }) => letters.reduce((n, letter, at) => n + (at % w && letter === letters[at - 1] ? 1 : 0), 0) < 5 / 8 * letters.length;
// Such a sum as a number from 0 to ALIKE.
const alikeOf = sum => (sum < 0 ? 0 : Math.floor(ALIKE * (ALL - empties(sum) - differences(sum)) / (ALL - empties(sum))));

// ---------- which square is which ----------

// How many pairs of squares have the same letter, one of each drawing.
function pairsOf(A, B) {
  const counts = new Map();
  for (const letter of A.letters) if (letter) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  return B.letters.reduce((sum, letter) => sum + (counts.get(letter) ?? 0), 0);
}

// For each square of `to` its place in `from` as a number, row * width + column, or -1. Read it, don't write to it: the
// newest ones are kept. All skins of a companion are fitted after each change of its drawing, and mostly several of them
// were colored on the same one.
const KEPT = 64, kept = new Map();
export function matchOf(from, to) {
  const both = JSON.stringify([from, to]), match = kept.get(both) ?? findMatch(from, to);
  kept.delete(both); kept.set(both, match);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value);
  return match;
}
function findMatch(from, to) {
  const A = read(from), B = read(to), { w, h } = B, size = w * h;
  const wide = Math.max(A.w, w) + 2 * EDGE, high = Math.max(A.h, h) + 2 * EDGE, before = gridOf(A, wide, high), after = gridOf(B, wide, high);
  const sums = new Int32Array(size), fives = new Uint16Array(w * (h + 4)), lookAt = (x, y) => compare(B, before, after, wide, x, y, sums, fives);

  // The moves to choose from: the one that puts most squares on their own letter, and those with most strong
  // ones. (Sorting keeps the order of those that are equal in everything.)
  let moves = [];
  if (pairsOf(A, B) < 40 * size) moves = movesByLetters(A, B, before, after, wide);
  else {
    const count = isRestless(B) ? (x, y) => countAt(B, before, after, wide, x, y, fives) : lookAt;
    for (let y = -REACH; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) moves.push(count(x, y));
  }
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
export function piecesOf({ letters, w, h }, corners) {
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

const rowsOf = (letters, { w, h }) => Array.from({ length: h }, (_, r) => Array.from(letters.subarray(r * w, (r + 1) * w), code => (code ? String.fromCharCode(code) : '.')).join(''));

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
  return carried(from, ink, to, match, (a, b) => a === b);
}
// isMeant: whether a square with the one letter can be one with the other.
function carried(from, ink, to, match, isMeant) {
  const A = read(from), B = read(to), paint = read(ink);
  if (paint.w !== A.w || paint.h !== A.h) throw new RangeError(`Paint of ${paint.w} x ${paint.h} squares on a drawing of ${A.w} x ${A.h}.`);
  if (match.length !== B.letters.length || match.some((place, at) => place !== -1 && !(B.letters[at] && A.letters[place] && isMeant(A.letters[place], B.letters[at])))) {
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

  return { ink: rowsOf(out, B), painted, landed, squares: B.squares, placed: match.reduce((sum, place) => sum + (place >= 0 ? 1 : 0), 0) };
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

// ---------- the steps of an idle animation ----------
// They are the same drawing with a part of it squeezed or in other colors, or a wing that is turned and folded. A painted
// square that has no place in one of them would go on and off.

// As matchOf, for steps so unlike each other that their letters don't say which square is which: the one in the same place
// is, measured from edge to edge of what is drawn, or the nearest one within two squares. So a wing half as wide has every
// second column of it, and in a drawing with the same outline each square is its own.
export function matchInPlace(from, to) {
  const A = read(from), B = read(to), a = edgesOf(A), b = edgesOf(B), along = (at, mine, its) => its.first + Math.floor((2 * (at - mine.first) + 1) * its.size / (2 * mine.size));
  return Int16Array.from(B.letters, (letter, at) => {
    if (!letter || !A.squares) return -1;
    const c = at % B.w;
    return around(A, along(c, b.columns, a.columns), along((at - c) / B.w, b.rows, a.rows), 0)[0]?.at ?? -1;
  });
}
// The squares of a drawing within two squares of a place, the nearest first, of two that are as near the one with that
// letter: [{ at, off }, ...].
function around({ w, h, letters }, c, r, letter) {
  const out = [];
  for (let y = Math.max(0, r - 2); y <= r + 2 && y < h; y++) for (let x = Math.max(0, c - 2); x <= c + 2 && x < w; x++) {
    const at = y * w + x;
    if (letters[at]) out.push({ at, off: Math.abs(x - c) + Math.abs(y - r) });
  }
  return out.sort((a, b) => a.off - b.off || (letters[b.at] === letter) - (letters[a.at] === letter) || a.at - b.at);
}
// The first row and column with a square in it, and how many there are up to the last one.
function edgesOf({ letters, w }) {
  const rows = [], columns = [];
  letters.forEach((letter, at) => { if (letter) { rows.push(Math.floor(at / w)); columns.push(at % w); } });
  const span = list => { const first = Math.min(...list); return { first, size: Math.max(...list) - first + 1 }; };
  return { rows: span(rows), columns: span(columns) };
}

// A match the other way: place in `from` -> its places in `to`.
function wentTo(match) {
  const went = new Map();
  match.forEach((place, at) => { if (place >= 0) { if (!went.has(place)) went.set(place, []); went.get(place).push(at); } });
  return went;
}

// The squares of `from` that weren't found, each with the squares of `to` it could be, the likeliest first: Map place ->
// places. It goes where its surroundings went. Of the moves that the squares found within two squares of it have, the one
// that most of them have comes first; of two that as many have, the one of a nearer square, then the shorter one. Moves
// to where `to` has no square are left out. Where none is left it stays where it is, if the drawings are of one size and
// there is a square. Squares without any place aren't in the map.
export function strays(from, to, match = matchOf(from, to)) {
  return placesFor(from, to, match).astray;
}
// And those without any, which are at the edge of what is squeezed or folded, a wing's tip: the squares of `to` within two
// squares of where the likeliest move leads, the nearest first, of two that are as near the one with its letter. In a map
// like that one. A square with nothing near isn't in it: that part isn't there.
export function nearest(from, to, match = matchOf(from, to)) {
  return placesFor(from, to, match).near;
}
function placesFor(from, to, match) {
  const A = read(from), B = read(to), went = wentTo(match), astray = new Map(), near = new Map(), sameSize = A.w === B.w && A.h === B.h;
  // The place in `to` that is there, or -1.
  const placeAt = (c, r) => (c >= 0 && c < B.w && r >= 0 && r < B.h && B.letters[r * B.w + c] ? r * B.w + c : -1);
  A.letters.forEach((letter, place) => {
    if (!letter || went.has(place)) return;
    const c = place % A.w, r = (place - c) / A.w, moves = new Map(), length = move => Math.abs(move.right) + Math.abs(move.down);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      if (c + x < 0 || c + x >= A.w || r + y < 0 || r + y >= A.h) continue;
      for (const at of went.get(place + y * A.w + x) ?? []) {
        const right = at % B.w - c - x, down = Math.floor(at / B.w) - r - y, name = `${right},${down}`, off = Math.abs(x) + Math.abs(y), move = moves.get(name);
        if (move) { move.n++; move.off = Math.min(move.off, off); } else moves.set(name, { right, down, n: 1, off });
      }
    }
    const likely = [...moves.values()].sort((a, b) => b.n - a.n || a.off - b.off || length(a) - length(b) || a.down - b.down || a.right - b.right);
    const there = likely.map(({ right, down }) => placeAt(c + right, r + down)).filter(at => at >= 0);
    if (there.length) { astray.set(place, there); return; }
    if (sameSize && placeAt(c, r) >= 0) { astray.set(place, [place]); return; }
    const [move] = likely.length || !sameSize ? likely : [{ right: 0, down: 0 }], beside = move ? around(B, c + move.right, r + move.down, letter) : [];
    if (beside.length) near.set(place, beside.map(({ at }) => at));
  });
  return { astray, near };
}

// As carry, and then every painted square that isn't in the new ink goes there too: a found one to its place (carry leaves
// out pieces of which it finds less than half), any other to the first of its places in `strays` that has no paint yet. When
// that place has its color already, two squares became one. A piece of which nothing is there after all that, a freckle on
// a painted cheek or on the tip of a wing, gets one square: of the paint around it, or the nearest there is (never the only
// one of another color). match: also one of matchInPlace.
export function carryAll(from, ink, to, match = matchOf(from, to)) {
  const got = carried(from, ink, to, match, () => true);
  if (got.landed === got.painted) return got;
  const A = read(from), B = read(to), paint = read(ink), out = read(got.ink).letters, went = wentTo(match), { astray, near } = placesFor(from, to, match);
  paint.letters.forEach((_, at) => { if (!A.letters[at]) paint.letters[at] = 0; });
  const pieces = piecesOf(paint, true), there = new Set();                // (there: the painted squares that are in the new ink)
  const put = (place, at) => { if (!out[at]) out[at] = paint.letters[place]; if (out[at] === paint.letters[place]) there.add(place); return there.has(place); };
  for (const place of pieces.flat()) for (const at of went.get(place) ?? []) put(place, at);
  for (const place of pieces.flat()) if (!there.has(place)) (astray.get(place) ?? []).some(at => put(place, at));
  for (const piece of pieces) if (!piece.some(place => there.has(place))) {
    const isSpare = at => out.indexOf(out[at]) !== out.lastIndexOf(out[at]);
    const [[place, at] = []] = piece.map(place => [place, (went.get(place) ?? astray.get(place) ?? near.get(place) ?? []).find(isSpare)]).filter(([, at]) => at !== undefined);
    if (at === undefined) continue;
    out[at] = paint.letters[place];
    there.add(place);
  }
  return { ...got, ink: rowsOf(out, B), landed: there.size };
}

export function sameOutline(a, b) {
  return a.length === b.length && a.every((row, r) => row.length === b[r].length && [...row].every((ch, c) => isEmpty(ch.charCodeAt(0)) === isEmpty(b[r].charCodeAt(c))));
}
