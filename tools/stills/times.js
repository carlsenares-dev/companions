// When a move's own thing begins and ends, and which moment of it tells most, read from what trace.js saw. Only arithmetic, for
// tools/move-times.mjs. A move is more than its own thing: it goes somewhere first, waits for a friend, and stands about afterwards.
//
//   usualOf(near)                 how somebody looks who only stands or walks: from the trace of its walk ("near")
//   oddOf(row, usual, asked)      why a moment isn't one of those, in a word, or '' when it is
//   timesOf(trace, usual, pick)   { from, still, to, doubts }: seconds after the move was asked for; still: as tools/stills.mjs chooses it (pick:
//                                 from stills-picks.json, null where it rather has none), or the best one of the thing where that lies outside of it. doubts: what speaks
//                                 against it, [{ weight, text }], for a person to look at
//   rowsOf(trace)                 its rows with names and words in the place of numbers
import { momentOf } from './moment.js';

export const FIELDS = ['time', 'worth', 'doing', 'x', 'y', 'jump', 'turn', 'alpha', 'sink', 'pose', 'extra', 'eyes', 'moving', 'rest', 'box', 'unlike', 'moved', 'things', 'bits', 'wide', 'high', 'others'];

// Getting somewhere, and looking about: what everybody does between two things.
const ORDINARY = new Set(['walk', 'route', 'hop', 'near', 'far', 'shuffle', 'aside', 'makeRoom', 'look', 'pause', 'settle']);
const LOOKS = 0.14;                                            // so much of it has to look another way before that counts: more than its eyes
const RISES = 0.7;                                             // so many of its pixels up or down within half a second are more than a step
const MOVES_AT_ALL = 3;                                        // fewer small pixels than that other than a moment before: nothing moves
const SHORT = 0.2, BESIDE = 0.5;                               // seconds: less than that is no thing, except so near one
const EYES = 0.7, AFTER = 3;                                   // seconds it may look somewhere before the thing and after it, and that still belongs to it,
const STEP_IN = 1.6;                                           // that the hop onto a place to sit or lean takes at most,
const HOLDS = 0.6;                                             // and that are enough of a last pose in which nothing moves any more
const LATEST = 2.5, PAUSE = 1.5, SHORTEST = 0.5;               // seconds from where on somebody should look at it: begins late, stands about in between or afterwards, is over at once

export function rowsOf({ rows, words }) {
  return rows.map(row => {
    const it = Object.fromEntries(FIELDS.map((field, i) => [field, row[i]]));
    for (const field of ['doing', 'pose', 'extra', 'eyes', 'rest', 'things']) it[field] = words[it[field]];
    it.things = it.things ? it.things.split(',') : [];
    it.others = it.others.map(([id, doing, pose, turn, jump, alpha, moving, box]) => ({ id: words[id], doing: words[doing], pose: words[pose], turn, jump, alpha, moving, box }));
    return it;
  });
}
const meets = (a, b) => !!a && !!b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const top = doing => doing.split('<')[0], first = doing => doing.split('<').at(-1);

export function usualOf(near) {
  const rows = rowsOf(near), most = of => Math.max(...rows.map(of)), least = of => Math.min(...rows.map(of));
  return { stands: rows[0].pose, ways: new Set(rows.map(row => top(row.doing)).filter(way => !ORDINARY.has(way))), poses: new Set(rows.map(row => row.pose)), things: new Set(rows.flatMap(row => row.things)), bits: most(row => row.bits), turn: most(row => Math.abs(row.turn)), jump: most(row => Math.abs(row.jump)),
    wide: [least(row => row.wide), most(row => row.wide)], high: [least(row => row.high), most(row => row.high)] };
}

export function oddOf(row, usual, key) {
  const { doing } = row;
  if (!row.box) return 'gone';
  if (row.alpha < 0.95) return 'pale';
  if (row.sink > 0) return 'sunk';
  // (Whoever is at something else meanwhile has things of its own, and what flies about may be theirs, too.)
  const elsewhere = new Set(row.others.filter(o => o.doing && first(o.doing) !== first(doing)).map(o => o.id));
  if (row.things.some(thing => !usual.things.has(thing) && !elsewhere.has(thing.split('@')[1]))) return 'things';
  if (row.rest && row.rest !== 'stand') return 'rests';
  if (ORDINARY.has(top(doing)) && key !== top(doing)) return '';
  if (row.bits > usual.bits && !elsewhere.size) return 'bits';
  if (!usual.poses.has(row.pose)) return 'pose';
  if (row.unlike > LOOKS && row.pose === usual.stands && !row.others.some(o => meets(o.box, row.box))) return 'look';
  if (Math.abs(row.turn) > usual.turn + 0.05) return 'turned';
  if (Math.abs(row.jump) > usual.jump + 1) return 'up';
  if (row.wide < usual.wide[0] - 0.5 || row.wide > usual.wide[1] + 0.5 || row.high < usual.high[0] - 0.5 || row.high > usual.high[1] + 0.5) return 'shape';
  // (A friend who takes part and is thrown about, hops, or can't be seen.)
  if (row.others.some(o => o.doing && first(o.doing) === first(doing) && !ORDINARY.has(top(o.doing)) && !o.moving && (Math.abs(o.turn) > 0.05 || Math.abs(o.jump) > 1 || o.alpha < 0.95))) return 'friend';
  return '';
}

// It stands there, but looks somewhere, or gathers itself: what goes with a thing just before and after it.
const isAbout = (row, before, start) => !!row.doing && !ORDINARY.has(top(row.doing)) && row.x === before.x
  && (!/^center\*?$/.test(row.eyes) || row.extra !== start.extra || Math.abs(row.jump) > 0.5 || row.high !== start.high || row.wide !== start.wide);

const wholeTrip = key => rows => rows.map(row => (row.doing.startsWith(`${key}<`) ? 'goes' : ''));
// Moves of which something else counts than what is odd: which moments are it.
const MOVES = {
  near: rows => rows.map(row => (row.moving ? 'walks' : '')),                                  // (the walk itself)
  pointer: rows => rows.map((row, i) => (i >= rows.findIndex(one => one.moving || one.jump || one.pose !== rows[0].pose) ? 'plays' : '')), // (running after it is the play)
  'party.join': rows => rows.map(row => (row.things.some(thing => !thing.includes('@')) ? 'dances' : '')), // (not how the other one puts everything up)
  babies: rows => rows.map(() => 'follow'),                                                    // (they are there at once, and trot along behind)
  rounds: rows => rows.map(row => (row.doing ? 'goes' : '')),                                  // (to go along behind is what it does)
  bunnyhop: wholeTrip('bunnyhop'), slide: wholeTrip('slide'),                                  // (they get about like that now and then when they only walk, too)
  think: rows => rows.map(() => 'thinks'),                                                     // (it looks up and about, nothing more)
  weather: rows => rows.map(() => 'falls'),                                                    // (it comes down at once, wherever one looks)
  'fight.evil': rows => rows.map(row => (row.doing ? 'evil' : '')),                            // (it is evil all the time, and goes about like that)
  'fight.ultra': (rows, whys) => whys.map((why, i) => (rows[i].things.length ? 'things' : '')), // (the big blow with all that comes with it, not how both take their places and get up again)
};

// The stretches in which something is going on: [[first, last], ...]. One moment alone is none, unless another stretch is right beside it.
function stretches(whys, rows) {
  const all = [];
  for (let i = 0; i < whys.length; i++) {
    if (!whys[i]) continue;
    const from = i;
    while (i + 1 < whys.length && whys[i + 1]) i++;
    all.push([from, i]);
  }
  const time = i => rows[Math.min(rows.length - 1, i)].time, lasts = ([a, b]) => time(b + 1) - time(a) >= SHORT - 0.01;
  return all.filter((one, i) => lasts(one) || (i > 0 && lasts(all[i - 1]) && time(one[0]) - time(all[i - 1][1]) < BESIDE) || (i + 1 < all.length && lasts(all[i + 1]) && time(all[i + 1][0]) - time(one[1]) < BESIDE));
}

export function timesOf(trace, usual, pick) {
  const { key, played, reason, said = [] } = trace, all = rowsOf(trace), start = all[0], rows = all.slice(1), last = rows.length - 1, doubts = [], doubt = (weight, text) => doubts.push({ weight, text });
  if (!rows.length) return { from: null, still: null, to: null, doubts: [{ weight: 9, text: 'nothing came of it' }] };
  if (!played && reason !== 'long') doubt(9, `it didn't play: ${reason}`);
  if (said.length) doubt(9, `an error: ${said[0]}`);
  if (reason === 'long' && key !== 'fight.evil') doubt(3, "it isn't over when nobody looks any more");
  let whys = rows.map(row => oddOf(row, usual, key));
  // (On its way up or down by something of its own, also one that always flies, and can't be told from a walk by its pose.)
  const rises = i => { const near = rows.slice(Math.max(0, i - 3), i + 4).map(row => row.y); return i > 0 && rows[i].y !== rows[i - 1].y && Math.max(...near) - Math.min(...near) > RISES; };
  rows.forEach((row, i) => { if (!whys[i] && row.doing && !ORDINARY.has(top(row.doing)) && rises(i)) whys[i] = 'air'; });
  const own = MOVES[key] ?? (usual.ways.has(key) ? wholeTrip(key) : null);                     // (or it gets about like that even when it only walks)
  if (own) whys = own(rows, whys);
  const found = stretches(whys, rows), at = i => rows[Math.max(0, Math.min(last, i))].time;
  let from = 0, to = last;
  if (found.length) [from, to] = [found[0][0], found.at(-1)[1]];
  else if (key !== 'pointer') doubt(8, 'only standing and walking is to be seen');
  if (found.length && !own) {
    const began = at(from), over = at(to);
    // The hop onto the place where it sits or leans.
    if (whys[from] === 'rests') {
      let n = from - 1;
      while (n > 0 && began - at(n) < STEP_IN && rows[n].y === rows[from].y) n--;
      if (n > 0 && began - at(n) < STEP_IN) { while (n > 0 && rows[n - 1].y !== rows[n].y) n--; from = n; }
    }
    const hopped = at(from);
    while (from > 1 && hopped - at(from - 1) < EYES && isAbout(rows[from - 1], rows[from - 2], start)) from--;
    // Where it stays as it is at the end, a moment of that is enough, unless that is what it does (it sits, it leans, it sleeps).
    const isStill = row => row.moved < MOVES_AT_ALL, calm = rows.slice(from, to + 1).filter(isStill).length / (to - from + 1);
    let n = to;
    while (n > from && isStill(rows[n])) n--;
    if (calm < 0.5 && whys[to] !== 'rests' && over - at(n) > HOLDS + 0.3) while (at(to) - at(n) > HOLDS) to--;
    else for (let i = to + 1; i <= last && at(i) - over < AFTER && i - to < 8; i++) if (isAbout(rows[i], rows[i - 1], start)) to = i;
  }
  const begins = from ? at(from) : 0, over = at(to + 1), still = stillOf(rows, begins, over, pick, doubt);
  const pause = own ? 0 : Math.max(0, ...found.slice(1).map(([a], i) => at(a) - at(found[i][1] + 1)));
  if (begins > LATEST && key !== 'party.join') doubt(1 + begins / 3, `it begins only after ${begins.toFixed(1)} s`);
  if (pause > PAUSE) doubt(pause / 2, `it only stands or walks for ${pause.toFixed(1)} s in between`);
  if (at(last) - over > PAUSE && !own && key !== 'text' && key !== 'nap') doubt((at(last) - over) / 2, `${(at(last) - over).toFixed(1)} s more come after it`);
  if (over - begins < SHORTEST) doubt(2, `it takes only ${(over - begins).toFixed(1)} s`);
  return { from: begins, to: over, still, doubts, whys, rows, found: found.map(([a, b]) => [at(a), at(b + 1)]) };
}

// The moment tools/stills.mjs takes for its picture (film.js: of a long move it looks at fewer and fewer moments).
function stillOf(rows, from, to, pick, doubt) {
  let shots = [], every = 1;
  rows.forEach((row, i) => { if ((i + 1) % every) return; shots.push(row); if (shots.length === 240) { shots = shots.filter((_, n) => n % 2 === 0); every *= 2; } });
  const best = (among, wish) => { const n = momentOf(among.map(row => row.worth), among.map(row => row.time), wish); return n === null ? null : among[n].time; };
  const time = best(shots, pick ?? null);
  if (pick === null) doubt(2, 'it has no picture on purpose: none of them was good enough');
  if (time !== null && time >= from && time <= to) return time;
  if (typeof pick === 'number') doubt(4, `the picture somebody chose for it (at ${time} s) isn't of this`);
  const all = rows.filter(row => row.time >= from && row.time <= to), sits = all.filter(row => row.rest && row.rest !== 'stand'), within = sits.length ? sits : all;   // (not the hop onto its seat)
  return best(within, sits.length ? '25%-90%' : null) ?? within[within.length >> 1]?.time ?? from;
}
