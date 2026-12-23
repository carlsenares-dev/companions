// The paint of a skin on a companion somebody made, after they changed it (own-skin.js asks for it, and says which companions
// those are). They change it themselves and see what comes of it. So whatever paint finds its place stays, in every drawing by
// itself, and none is taken away because of what another one lost. One stroke changes little then.
//
//   stayingPaint(skin, kept, about, known, matches, bring)  → { drawings, plain, kept, lost }
//
//   kept    what is kept of each drawing: key -> { on, ink or plain }
//   about   { today, limbs, steps, behind, groups }: the drawings of today, and which show one after the other (own-skin.js)
//   known   the letters with a color today
//   matches how much may be compared (Matches in own-skin.js). Each drawing is always compared with the one it was. More only as long
//           as that lasts, the likeliest first: what isn't found then has plain colors, and its paint is still in the file
//   bring   (key, painted, idle) → what a drawing nobody colored gets from those that are painted, as in any companion
//   → drawings, plain   as in "ink" (ink.js)
//   → kept  what is kept of the drawings of today now: key -> { on, ink or plain }, for whoever colors on (maker/coloring.js)
//   → lost  the keys of the kept drawings of whose paint nothing is seen any more
//
// A drawing has the paint of what is kept for it, square for square where it is the same, else each square that is still there
// (stay.js) has its paint. New squares have the plain color of the skin: what somebody chose for that letter, else the paint most
// of its squares in front have. One that was left plain stays plain, and one without paint stays unpainted.
//   - Legs, arms and what hangs from it are told apart by numbers and names that change with the drawing: one leg of several goes,
//     or the right arm is no longer like the left one. Each has the paint of what it showed before (cameFrom), and where one drawing
//     was both, on the side where it was: the engine draws it turned around for the legs on the right and for the left arm.
//   - What belongs to something else now takes its paint along: legs that are part of the body, also when nothing else of the body is
//     painted, or an arm that was cut out of it (resettled).
//   - A view that is another one's drawing now has that one's paint: the side of a companion that looks to the right. And a whole
//     drawing that was turned around, or upside down, is turned with its paint.
//   - Drawings that show quickly one after the other: each keeps what found its place, so what is done to all of them does the same
//     to the paint in all of them. None shows plain colors between painted ones. One that is another drawing altogether has the
//     paint in the same places, measured from edge to edge. Where one was left plain on purpose, all of them are plain.
//
// Known limits:
//   - The legs seen from the side that get a drawing of their own have one for all of them, and the engine turns none of these
//     around: a mark on one on the right changes its side then.
//   - Where of two legs that were one drawing only one can still be seen in the body, its place there says which it was: right of the
//     middle is the right one.
//   - Of three different legs one goes, and then another one gets a new foot: it can have the paint of the one that went.
//   - A file made to take as long as it can, with 28 limbs and twelve skins, opens in about half a second, and a stroke in it takes about
//     as long. What somebody makes in the editor is far from that.

import { carryAll, matchInPlace } from './carry.js';
import { atMost, count, idleOf, joined, mainOf, nameOf, plainOf, sizeOf } from './own-skin.js';
import { gridOf, sameInPlace, squaresIn, whereNow } from './stay.js';

const VIEWS = ['front', 'side', 'left'];
const NEW = ' ', EMPTY = '.';           // a square that wasn't there when it was colored, and none
const BETTER = 1.1;                     // how much more like it the drawing of another view has to be to be the one it came from
const OTHER = 0.1;                      // what is less alike than this is another drawing altogether
const SEVERAL = 4, LEAST = 0.8;         // how many squares say which part something was, and how much of it has to be there
const LOOKS = 4, STEPS = 1024;          // how many quick looks, and how many squares of parts laid on another drawing, are one comparison's work

const LARGEST = 48 * 48;                // squares
const MANY = 12;                        // legs

const hasPaint = ink => !!ink && ink.some(row => /[^. ]/.test(row));
const turned = rows => rows.map(row => [...row].reverse().join('')), rootOf = was => was.of ?? was;
const mirrored = was => ({ on: turned(was.on), ink: turned(was.ink), of: rootOf(was) }), upended = was => ({ on: was.on.toReversed(), ink: was.ink.toReversed(), of: rootOf(was) });
const same = (a, b) => a.length === b.length && a.every((row, r) => row === b[r]);
// They can't be more alike in place than this: a square is only the same where its letter is.
const couldBe = (a, b) => Math.min(atMost(a, b), atMost(b, a));
const mapRows = (rows, change) => rows.map((row, r) => Array.from(row, (ch, c) => change(ch, c, r)).join(''));

export function stayingPaint(skin, kept, { today, limbs, steps, behind, groups }, known, matches, bring) {
  const all = new Map([...today, ...limbs]), from = cameFrom(kept, all, matches), inks = new Map(), used = new Map(), others = new Set(), plains = new Set(), landed = new Set();
  for (const [key, was] of from) {
    if (was.plain) { plains.add(key); continue; }
    const rows = all.get(key), { ink, taken, like } = paintOn(key, rows, was, kept, landed, matches);
    inks.set(key, ink);
    if (taken) used.set(key, taken);
    if (like < OTHER && hasPaint(was.ink)) others.add(key);
  }
  resettled(kept, limbs, today, from, inks, used, landed, matches);

  // The plain colors, by the squares that are still there. A letter without any has what it had.
  const itself = { inks: Object.fromEntries(Object.keys(skin.inks).map(letter => [letter, letter])) };
  const still = new Map(['front', 'side'].filter(view => today.has(view) && from.has(view)).map(view => [view, { on: mapRows(today.get(view), (ch, c, r) => (inks.get(view)?.[r][c] === NEW ? EMPTY : ch)), ink: inks.get(view) }]));
  const seen = new Set([...still.values()].flatMap(({ on }) => on).join('')), before = Object.entries(plainOf(itself, kept, known)).filter(([letter]) => !seen.has(letter));
  const plain = { ...Object.fromEntries(before), ...plainOf(itself, still, known) }, plainAt = letter => (Object.hasOwn(skin.colors, letter) ? EMPTY : plain[letter] ?? EMPTY);
  const filled = (key, ink) => mapRows(ink, (ch, c, r) => (ch === NEW ? plainAt(all.get(key)[r][c]) : ch));
  for (const [key, ink] of inks) inks.set(key, filled(key, ink));

  // Those that weren't there when it was colored.
  const idle = idleOf(steps), painted = keys => keys.filter(key => hasPaint(inks.get(key))).map(key => [key, { on: today.get(key), ink: inks.get(key) }]);
  const there = [...today.keys()].filter(key => inks.has(key)), main = key => mainOf(key, today);
  for (const key of today.keys()) if (!from.has(key)) {
    const animation = idle.get(key), ink = bring(key, painted(there.filter(one => !animation || animation.keys.has(one) || one === main(key))), animation);
    if (ink) inks.set(key, filled(key, ink));
  }

  for (const keys of joinedLists([...groups, ...steps.map(one => one.keys), ...behind])) inARow(keys, { all, from, inks, others, plains, landed });
  // (What is new beside the body has its plain colors as paint, as it gets them when somebody colors on.)
  for (const [key, rows] of limbs) if (!inks.has(key) && !plains.has(key)) inks.set(key, filled(key, mapRows(rows, ch => (ch === EMPTY ? EMPTY : NEW))));

  // (In today's order, so that the same skin always reads the same.)
  const now = new Map([...all].filter(([key]) => inks.has(key) || plains.has(key)).map(([key, on]) => [key, inks.has(key) ? { on, ink: inks.get(key) } : { on, plain: true }]));
  const drawings = Object.fromEntries([...now].filter(([, { ink }]) => ink).map(([key, { ink }]) => [key, ink]));
  return { drawings, plain: plainOf(skin, now, known), kept: Object.fromEntries(now), lost: [...kept].filter(([, was]) => hasPaint(was.ink) && !landed.has(was)).map(([key]) => key) };
}

// The paint of one drawing: { ink: its grid, NEW where a square is new, taken: which squares it has its paint from, like }.
function paintOn(key, rows, was, kept, landed, matches) {
  if (same(was.on, rows)) { landed.add(rootOf(was)); return { ink: [...was.ink], like: 1 }; }
  if (!hasPaint(was.ink)) return { ink: mapRows(rows, () => EMPTY), like: 1 };
  // (Turned around as a whole. In a checked body that would look like one that was moved, too.)
  const around = [mirrored(was), upended(was)].find(({ on }) => same(on, rows));
  if (around) { landed.add(around.of); return { ink: around.ink, like: 1 }; }
  let best = { was, ...whereNow(was.on, rows) };
  if (best.like * BETTER < 1) {
    const views = VIEWS.includes(key) ? VIEWS.filter(view => view !== key && hasPaint(kept.get(view)?.ink)).map(view => kept.get(view)) : [];
    // (Only where it's plain to see: looking closely takes its time, and finds a place for many a square that is none of it.
    // Where there is no time for that any more, what is plain to see is what it has.)
    const seen = [];
    for (const other of [...views, mirrored(was), upended(was)]) {
      if (couldBe(other.on, rows) <= BETTER * best.like || !matches.takes(sizeOf(rows) / LOOKS)) continue;
      const found = { was: other, ...sameInPlace(other.on, rows) };
      if (found.like > BETTER * best.like) seen.push(found);
      if (found.like * BETTER >= 1) break;
    }
    // (The likeliest first: in a large drawing there is time for one or two.)
    for (const one of seen.sort((a, b) => b.like - a.like)) {
      const found = matches.takes(sizeOf(rows)) ? { was: one.was, ...whereNow(one.was.on, rows) } : one;
      if (found.like > BETTER * best.like) best = found;
      if (best.like * BETTER >= 1) break;
    }
  }
  return { ink: inkFrom(best, rows, landed), like: best.like, ...(best.was === was && { taken: new Set(best.places) }) };
}
function inkFrom({ was, places }, rows, landed) {
  const paint = was.ink.join(''), w = rows[0].length;
  if (places.some(place => place >= 0 && paint[place] !== EMPTY)) landed.add(rootOf(was));
  return mapRows(rows, (ch, c, r) => (ch === EMPTY ? EMPTY : paint[places[r * w + c]] ?? NEW));
}

// ---------- which drawing it was ----------

// What is kept of each of today's drawings: key -> { on, ink or plain }. Its own, and for what is beside the body what it showed
// when it had no drawing of its own: the right arm that of both, one of several legs that of all of them (mirrored on the right).
const SHOWED = { armR: ['arm'], armSide: ['arm'], legSide: ['leg'], sideHanging: ['hanging'] };
const isBeside = key => !/^(front|side|left)([.@]|$)/.test(key);
function cameFrom(kept, all, matches) {
  const out = new Map(), pairs = new Map();
  for (const [key, rows] of all) {
    const { word, look, number } = nameOf(key), name = `${word}.${look}`;
    if (number !== undefined && !pairs.has(name)) {
      const was = listed(kept, word, look), now = listed(all, word, look), which = sameNumbers(was.map(([, { on }]) => on), now.map(([, on]) => on));
      pairs.set(name, new Map(now.map(([one], i) => [one, { was: was[which[i]]?.[1], isRight: 2 * i >= now.length }])));
    }
    const its = pairs.get(name)?.get(key), was = !isBeside(key) ? kept.get(key) : number === undefined ? showedAlone(key, rows, kept, all) : its.was ?? showed(word, number, rows, kept, its.isRight, matches);
    if (was) out.set(key, was);
  }
  return out;
}
const listed = (all, word, look) => [...all].map(([key, one]) => [key, one, nameOf(key)]).filter(([, , its]) => its.word === word && its.look === look && its.number !== undefined).sort((a, b) => a[2].number - b[2].number);
// One of several: what all of them showed. The engine turns that around for the legs on the right.
function showed(word, number, rows, kept, isRight, matches) {
  const others = SHOWED[word] ?? [], name = [word, ...others.flatMap(one => [`${one}.${number}`, one])].find(one => kept.has(one)), was = kept.get(name);
  if (!was?.ink || !/^leg/.test(word)) return was ?? null;
  const ways = [was, mirrored(was)], [first, other] = isRight && name === 'leg' ? ways.reverse() : ways, exact = [first, other].find(({ on }) => same(on, rows));
  return exact ?? (matches.takes(sizeOf(rows)) && whereNow(other.on, rows).like > whereNow(first.on, rows).like ? other : first);
}
// The only one, or one for all of them: its own, or what one of those showed that aren't there any more. Of two different legs or
// arms the one that is left is the one that looks like it.
function showedAlone(key, rows, kept, all) {
  const { word, look } = nameOf(key), numbered = one => listed(kept, one, look).map(([name]) => name), others = SHOWED[word] ?? (word === 'arm' ? ['armR'] : []);
  const names = [key, ...numbered(word), ...others.flatMap(one => [one, ...numbered(one)])].filter(name => kept.has(name)), found = names.find(name => (name === key || !all.has(name)) && same(kept.get(name).on, rows)) ?? likestOf(names, key, rows, kept);
  return kept.get(found) ?? null;
}
// (It was changed since as well: that one of them it's still most like. Its own, where there is one, always is.)
function likestOf(names, key, rows, kept) {
  if (names[0] === key || names.length < 2) return names[0];
  const like = new Map(names.map(name => [name, sameInPlace(kept.get(name).on, rows).like]));
  return names.reduce((best, name) => (like.get(name) > like.get(best) ? name : best));
}
// Which of those there were each of today's is. As many as before: the same ones. Else as many as can be are the very same drawing,
// in their order, and what is between two of them is what was between them.
function sameNumbers(was, now) {
  if (was.length === now.length) return now.map((_, i) => i);
  const most = Array.from({ length: now.length + 1 }, () => Array(was.length + 1).fill(0)), out = Array(now.length).fill(undefined);
  for (let i = now.length - 1; i >= 0; i--) for (let j = was.length - 1; j >= 0; j--) most[i][j] = same(now[i], was[j]) ? most[i + 1][j + 1] + 1 : Math.max(most[i + 1][j], most[i][j + 1]);
  for (let i = 0, j = 0; i < now.length && j < was.length;) if (same(now[i], was[j])) out[i++] = j++; else if (most[i + 1][j] >= most[i][j + 1]) i++; else j++;
  out.forEach((j, i) => {
    if (j !== undefined) return;
    const free = (out[i - 1] ?? -1) + 1, next = out.slice(i).find(one => one !== undefined) ?? was.length;
    if (free < next && (i === 0 || out[i - 1] !== undefined)) out[i] = free;
  });
  return out;
}

// ---------- what belongs to something else now ----------

// Paint that has no place in its own drawing, because its squares are in another one: a leg that is part of the body now, an arm
// that was cut out of the body, a leg that hangs. Each is looked for as a whole among the squares that are new.
function resettled(kept, limbs, today, from, inks, used, landed, matches) {
  const known = new Set([...from.values()].map(rootOf)), left = [...kept].filter(([key, was]) => isBeside(key) && !known.has(was) && hasPaint(was.ink)), viewOf = key => (/^side|Side$/.test(nameOf(key).word) ? 'side' : 'front');
  const parts = left.map(([key, was]) => ({ word: nameOf(key).word, n: count(was.on), ways: [was, mirrored(was)] }));
  for (const [key, rows] of limbs) if (!from.has(key)) {
    const best = likest(key, rows, parts, matches), ink = best ? inkFrom(best, rows, landed) : cutOut(key, rows, kept.get(viewOf(key)), used.get(viewOf(key)), matches);
    if (ink) inks.set(key, ink);
  }
  if (left.length) for (const view of ['front', 'side']) if (inks.has(view)) {
    const rows = today.get(view), was = from.get(view), isBare = !hasPaint(was.ink), mine = left.filter(([key]) => viewOf(key) === view);
    if (isBare && same(was.on, rows)) continue;
    const now = isBare ? inkFrom({ was, places: whereNow(was.on, rows).places }, rows, landed) : inks.get(view), free = { is: now.map(row => Array.from(row, ch => ch === NEW)), n: now.join('').split(NEW).length - 1 };
    // (A side can show the front's.)
    const ink = (mine.length ? mine : left).reduce((ink, [key, was]) => joinedTo(ink, rows, free, nameOf(key), was, landed, matches), now);
    // (Nobody painted the body: what is new there stays unpainted as well, but for what was painted while it was a leg.)
    inks.set(view, isBare ? mapRows(ink, ch => (ch === NEW ? EMPTY : ch)) : ink);
  }
}
// Which of those that lost their place a new one is: { was, places }, or null. Those of its kind first, then the most alike in size.
function likest(key, rows, parts, matches) {
  const n = count(rows), { word } = nameOf(key), all = parts.filter(part => Math.min(part.n, n) > Math.max(part.n, n) / 2), exact = all.flatMap(({ ways }) => ways).find(({ on }) => same(on, rows));
  if (exact) return { was: exact, ...whereNow(rows, rows) };
  const far = part => (part.word === word ? 0 : LARGEST) + Math.abs(part.n - n), found = new Map();
  for (const was of all.toSorted((a, b) => far(a) - far(b)).flatMap(({ ways }) => ways)) if (matches.takes(sizeOf(rows))) found.set(was, whereNow(was.on, rows)); else break;
  // (Of two that are as much alike the one that comes first in the file.)
  const best = all.flatMap(({ ways }) => ways).filter(was => found.has(was)).reduce((most, was) => (found.get(was).like > most.like ? { was, ...found.get(was) } : most), { like: 0.5 });
  return best.was ? best : null;
}
// The paint of a view with that of a part that is in it now, in each place where it is. One drawing can be that of several: all legs,
// or both arms. The engine turns it around for the legs on the right and for the left arm, so a mark is on the same side of
// each as it was. Legs are looked for in the lower half and all in one row, two arms as far apart as there are any: what somebody
// has drawn since in the same color, ears or a hat, is neither. free: which of its squares are new and have no part yet, and how many.
function joinedTo(ink, rows, free, { word, number }, was, landed, matches) {
  if (free.n < LEAST * count(was.on)) return ink;
  const ways = [was, mirrored(was)].map(({ on, ink }) => ({ on, ink, shape: shapeOf(on) })), places = [], whole = shapeOf(rows), isLeg = /^leg/.test(word), isArm = /^arm/.test(word);
  const isLow = ([, y]) => 2 * y + ways[0].shape.h > 2 * whole.r0 + whole.h, isInRow = ([, y]) => y === places[0].found[1];
  const among = all => (isLeg ? all.filter(places.length ? isInRow : isLow).sort((a, b) => b[1] - a[1] || a[0] - b[0]) : isArm && places.length ? all.sort((a, b) => b[0] - a[0] || b[1] - a[1]) : all);
  for (let n = number !== undefined ? 1 : isArm ? 2 : MANY; n > 0; n--) {
    const area = gridOf(mapRows(rows, (ch, c, r) => (free.is[r][c] ? ch : EMPTY))), [found, way] = ways.map(way => [placeOf(way.shape, area, matches, among), way]).find(([found]) => found) ?? [];
    if (!found) break;
    const fits = ways.filter(one => one === way || isAt(one.shape, area, found));
    places.push({ found, fits });
    for (const [c, r] of way.shape.squares) if (free.is[r + found[1]]?.[c + found[0]]) { free.is[r + found[1]][c + found[0]] = false; free.n--; }
  }
  if (!places.length) return ink;
  landed.add(was);
  // (Which of them it is, from the left: -1 or 1. One alone goes by where it is.)
  const middle = middleOf(whole), sideOf = (found, i) => (places.length > 1 ? Math.sign(2 * i + 0.5 - places.length) : Math.sign(middleOf(ways[0].shape, found) - middle));
  const turnedOn = number !== undefined ? 0 : { leg: 1, arm: -1 }[word] ?? 0, cells = ink.map(row => [...row]);
  places.sort((a, b) => a.found[0] - b.found[0]).forEach(({ found: [x, y], fits }, i) => {
    const wanted = ways[turnedOn && sideOf([x, y], i) === turnedOn ? 1 : 0], { on, ink: paint, shape } = fits.includes(wanted) ? wanted : fits[0];
    for (const [c, r] of shape.squares) if (cells[r + y]?.[c + x] === NEW && rows[r + y][c + x] === on[r + shape.r0][c + shape.c0]) cells[r + y][c + x] = paint[r + shape.r0][c + shape.c0];
  });
  return cells.map(row => row.join(''));
}
// The paint of a part that was a part of a view before: was, what is kept of that. taken: its squares that are still there.
function cutOut(key, rows, was, taken, matches) {
  if (!hasPaint(was?.ink) || !taken) return null;
  const w = was.on[0].length, area = gridOf(mapRows(was.on, (ch, c, r) => (taken.has(r * w + c) ? EMPTY : ch)));
  const ways = [rows, turned(rows)].map(part => ({ part, shape: shapeOf(part) })), [found, first] = ways.map(way => [placeOf(way.shape, area, matches), way]).find(([found]) => found) ?? [];
  if (!found) return null;
  const isLeftArm = nameOf(key).word === 'arm' && middleOf(ways[0].shape, found) < middleOf(shapeOf(was.on)), { part, shape } = isLeftArm && isAt(ways[1].shape, area, found) ? ways[1] : first;
  const ink = mapRows(part, (ch, c, r) => {
    const [x, y] = [c - shape.c0 + found[0], r - shape.r0 + found[1]];
    if (ch === EMPTY || was.on[y]?.[x] !== ch || taken.has(y * w + x)) return ch === EMPTY ? EMPTY : NEW;
    taken.add(y * w + x);
    return was.ink[y][x];
  });
  return part === rows ? ink : turned(ink);
}
// The squares of a part, from its first column and row (c0, r0) on: [column, row, letter], as wide and high as they are.
function shapeOf(rows) {
  const all = rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === EMPTY ? [] : [[c, r, ch.charCodeAt(0)]]))), [c0, r0, c1, r1] = [Math.min(...all.map(q => q[0])), Math.min(...all.map(q => q[1])), Math.max(...all.map(q => q[0])), Math.max(...all.map(q => q[1]))];
  return { c0, r0, w: c1 - c0 + 1, h: r1 - r0 + 1, squares: all.map(([c, r, letter]) => [c - c0, r - r0, letter]) };
}
const middleOf = ({ c0, w }, [x] = [c0]) => 2 * x + w;                     // (twice the column, for a part at x)
// Where among some squares of a drawing (area, stay.js) a part is, [column, row]: at least four of five of its own are of the same letter
// there. Of several such places the one with most, then the furthest left, then the lowest. among: which of them count, in another order.
const mostOff = ({ squares }) => Math.floor((1 - LEAST) * squares.length + 1e-9);
function offAt({ squares }, { w, h, letters }, [x, y], most) {
  let off = 0;
  for (const [c, r, letter] of squares) if ((c + x >= w || r + y >= h || letters[(r + y) * w + c + x] !== letter) && ++off > most) break;
  return off;
}
const isAt = (shape, area, at) => offAt(shape, area, at, mostOff(shape)) <= mostOff(shape);
function placeOf(shape, area, matches, among = places => places) {
  const least = shape.squares.length - mostOff(shape), { w, h } = area, all = [];
  if (shape.squares.length < SEVERAL || area.squares < least || !matches.takes(Math.ceil(w * h / STEPS))) return null;
  for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (squaresIn(area, x, y, Math.min(w, x + shape.w), Math.min(h, y + shape.h)) >= least) all.push([x, y]);
  const places = among(all);
  if (!places.length || !matches.takes(Math.ceil(places.length * shape.squares.length / STEPS))) return null;
  let best = null, most = mostOff(shape);
  for (const at of places) {
    const off = offAt(shape, area, at, most);
    if (off > most) continue;
    best = at;
    if (off === 0) break;
    most = off - 1;                                                      // (only one with more of it is better)
  }
  return best;
}

// ---------- one after the other ----------

const joinedLists = lists => [...new Set(joined(lists).values())].map(set => [...set]);
// Drawings that show quickly one after the other: none is plain between painted ones. others: those that are another drawing now.
function inARow(keys, { all, from, inks, others, plains, landed }) {
  if (keys.some(key => plains.has(key))) { for (const key of keys) if (all.has(key)) { inks.delete(key); plains.add(key); } return; }
  const painted = keys.filter(key => hasPaint(inks.get(key)) && !others.has(key));
  for (const key of keys) if (all.has(key) && (others.has(key) || !inks.has(key))) {
    const was = others.has(key) ? from.get(key) : painted.length ? { on: all.get(painted[0]), ink: inks.get(painted[0]) } : null;
    if (!was) continue;
    inks.set(key, carryAll(was.on, was.ink, all.get(key), matchInPlace(was.on, all.get(key))).ink);
    if (hasPaint(inks.get(key))) landed.add(rootOf(was));
  }
}
