// What the page shows of a recorded move: its two lists of pictures as one row, and what in them goes round. Both take one cut of a move (`fine` or
// `small`, as recorded.js gives them) and change nothing in it. Pure, for tests in Node.
//
//   inOneRow(cut)   → [{ start, ms, picture, since, show, begins }]
//       start, ms   when it is there and for how long, in ms. One ends where the next one starts, and together they last as long as the move
//       picture     which of cut.pictures the companion is in then, and since: how long it has been there when this begins
//       show        what is around it then: which of cut.shows, or null
//       begins      whether a picture of the companion begins here. Without that only something around it changes
//     A new one begins wherever one of the two lists has a new one, so one can be shorter than any picture is by itself.
//
//   rounds(cut)     → [{ from, to, times, one, pictures, ms, goes }], from the first to the last, [] when nothing goes round
//       from, to    the pictures of the companion that are all of them together: from the first one up to the one that comes after them
//       times       how often it goes round: LEAST times or more
//       one         the picture with which the round to show begins, and pictures: how many it has. It is the first one, or the first one without a blink
//       ms          how long one round is. All of them are as long as the pictures from `from` to `to`, but for a moment or two at either end (SLACK)
//       goes        [right, up]: how many squares further each round is than the one before. [0, 0] when it stays where it is
//
// It goes round where the companion stands the same way again and again, always after the same time, wherever it has got to meanwhile. That is asked of
// every moment and not of the pictures themselves: the same movement can be cut in two ways. A blink comes by chance, so it makes no round another
// one, and blinking alone is no round. What is around the companion counts for nothing.
const STEP = 1000 / 30;                                        // ms between two moments that are compared
const LEAST = 3, SLACK = 2, SHORT = 6;                         // times; moments by which one may be early or late, and no more than one of so many of a round
const BLINK = 320;                                             // ms its eyes are shut at most for a blink
// How far apart two moments of two rounds may be: squares, radians of all of it, of a part, and times its size.
const WAY = { at: 1.1, turn: 0.16, joint: 0.18, size: 0.13 };

export function inOneRow({ ms, pictures, around }) {
  const starts = list => { let at = 0; return list.map(one => { const start = at; at += one.ms; return start; }); };
  const own = starts(pictures), beside = starts(around), all = [...new Set([...own, ...beside])].sort((a, b) => a - b), last = (list, at) => list.findLastIndex(start => start <= at);
  return all.map((start, i) => {
    const picture = last(own, start);
    return { start, ms: (all[i + 1] ?? ms) - start, picture, since: start - own[picture], show: around[last(beside, start)].show, begins: own[picture] === start };
  });
}

// ---------- what goes round ----------
export function rounds(cut) {
  const film = momentsOf(cut), found = [];
  // What saves most comes first, and then the same is asked of what is left before it and after it.
  (function look(from, to) {
    let best = null;
    for (let one = from; one < to; one++) for (let n = 2; n * LEAST <= to - from + SLACK && one + n <= to; n++) {
      const its = goesRound(film, one, n, from, to);
      if (its && (!best || its.saves > best.saves || (its.saves === best.saves && its.off < best.off))) best = its;
    }
    if (!best) return;
    const { saves, off, ...round } = best;
    look(from, round.from); found.push(round); look(round.to, to);
  })(0, cut.pictures.length);
  return found;
}

// Its moments: what it looks like in each (`look`, null in a blink) and where all of it is that can go evenly (`goes`).
function momentsOf({ pictures, shows }) {
  const looks = new Map(), lookOf = word => looks.get(word) ?? looks.set(word, looks.size).get(word), states = pictures.map(stateOf);
  const turning = [...new Set(states.flatMap(({ self }) => Object.keys(self?.joints ?? {})))], moving = [...new Set(states.flatMap(({ self }) => Object.keys(self?.parts ?? {})))];
  const ways = [WAY.at, WAY.at, WAY.turn, WAY.size, WAY.size, ...turning.map(() => WAY.joint), ...moving.flatMap(() => [WAY.at, WAY.at])], places = states.map(({ self, at }) => [...at, self?.turn ?? 0, (self?.size ?? 1) * (self?.stretch[0] ?? 1), (self?.size ?? 1) * (self?.stretch[1] ?? 1),
    ...turning.map(part => self?.joints?.[part] ?? 0), ...moving.flatMap(part => self?.parts?.[part]?.at ?? [0, 0])]);
  // A picture of something in its place is where its first square is.
  function stateOf({ self, instead, ms }, i) {
    if (!self) { const show = shows[instead]; return { self, at: show ? [show.left, show.up] : [0, 0], look: lookOf(show ? `${show.wide} ${show.squares}` : 'nothing') }; }
    const { view, left, sits, eyes, shut, usual, drawing, colored, hidden, off = [], parts = {} } = self, isOpen = one => !one?.self?.shut, isBlink = shut && ms <= BLINK && isOpen(pictures[i - 1]) && isOpen(pictures[i + 1]);
    return { self, at: self.at, look: isBlink ? null : lookOf(JSON.stringify([view, left, sits, shut || eyes, !!usual, usual ? null : drawing, colored ?? null, !!hidden, off, Object.keys(parts).filter(part => parts[part].front !== undefined).map(part => [part, parts[part].front])])) };
  }
  const starts = [], list = [];
  let start = 0;
  pictures.forEach(({ ms, glides }, i) => {
    starts.push(Math.round(start / STEP));
    for (let n = starts[i]; n < Math.round((start + ms) / STEP); n++) { const part = glides && places[i + 1] ? Math.max(0, n * STEP - start) / ms : 0; list.push({ look: states[i].look, goes: part ? places[i].map((v, k) => v + (places[i + 1][k] - v) * part) : places[i] }); }
    start += ms;
  });
  return { list, starts: [...starts, list.length], ways, pictures };
}

const TURN = 2 * Math.PI;
// Two moments, the second of them so much further on. (Turned all the way round it is where it was.)
function isLike(a, b, ways, [right, up]) {
  if (a.look !== b.look && a.look !== null && b.look !== null) return false;
  return ways.every((way, i) => { let by = b.goes[i] - a.goes[i] - (i === 0 ? right : i === 1 ? up : 0); if (i === 2) by -= TURN * Math.round(by / TURN); return Math.abs(by) <= way; });
}

// Whether the n pictures from `one` on come again and again, in whole rounds from one of the pictures `from` up to one of those `to`: as many as there are.
function goesRound({ list, starts, ways, pictures }, one, n, from, to) {
  const begin = starts[one], long = starts[one + n] - begin, ms = pictures.slice(one, one + n).reduce((sum, { ms }) => sum + ms, 0), its = list.slice(begin, begin + long), slack = Math.min(SLACK, Math.floor(long / SHORT));
  if (long * LEAST > starts[to] - starts[from] + slack) return null;
  // How much further on round k is, or null when it is another one. Round 0 is the one that is looked at.
  const round = k => {
    const at = begin + Math.round(k * ms / STEP), low = starts[from] - slack, high = starts[to] + slack;
    if (at < low || at + long > high) return null;
    const there = i => list[Math.min(list.length - 1, Math.max(0, at + i))], by = [0, 1].map(axis => its.reduce((sum, { goes }, i) => sum + there(i).goes[axis] - goes[axis], 0) / long);
    return its.every((moment, i) => { for (let late = 0; late <= slack; late++) if (isLike(moment, there(i + late), ways, by) || isLike(moment, there(i - late), ways, by)) return true; return false; }) ? by : null;
  };
  // Each goes as much further as the one before, on either side of the one that is looked at.
  let further = null;
  const edge = at => { let near = from; for (let i = from; i <= to; i++) if (Math.abs(starts[i] - at) < Math.abs(starts[near] - at)) near = i; return Math.abs(starts[near] - at) <= SLACK ? near : null; };
  const way = direction => {
    const all = [];
    for (let k = direction, was = [0, 0]; ; k += direction) {
      const by = round(k);
      if (!by) return all;
      const more = by.map((v, i) => (v - was[i]) * direction);
      further ??= more; was = by;
      if (more.some((v, i) => Math.abs(v - further[i]) > WAY.at)) return all;
      all.push({ by, k, edge: edge(begin + Math.round((direction > 0 ? k + 1 : k) * ms / STEP)) });
    }
  };
  const ends = [{ k: 0, by: [0, 0], edge: one + n }, ...way(1)].filter(({ edge }) => edge !== null), begins = [{ k: 0, by: [0, 0], edge: one }, ...way(-1)].filter(({ edge }) => edge !== null), last = ends.at(-1), first = begins.at(-1);
  const times = last.k - first.k + 1, goes = last.by.map((v, i) => Math.round((v - first.by[i]) / Math.max(1, times - 1) * 100) / 100 + 0), saves = last.edge - first.edge - n, off = Math.abs(times * ms / STEP - starts[last.edge] + starts[first.edge]);
  return times >= LEAST && saves >= n && isMove(its, ways, goes) ? { from: first.edge, to: last.edge, times, one, pictures: n, ms, goes, saves, off } : null;
}
// Something happens in it besides a blink, and besides going on evenly.
function isMove(its, ways, further) {
  const [first] = its, seen = its.filter(({ look }) => look !== null);
  return seen.some(({ look }) => look !== seen[0].look) || its.some(({ goes }, i) => ways.some((way, k) => Math.abs(goes[k] - first.goes[k] - (further[k] ?? 0) * i / its.length) > way / 2));
}
