// A move that was read moment by moment (record.js) as pictures: when each begins, how long it stays, and what it shows. Nothing here asks
// whose move it is or what it is called: only how the companion stands, where it is and what its squares look like.
//
//   cutInto(prepare(film), FINE or SMALL)   → { ms, pictures, around, shows, colors, over, mark }     SMALL: as much as an animation that is kept may have
//       pictures   [{ ms, glides, self or null, instead: which of `shows` or null }]: what the companion does, from the first to the last
//       self       as in `steps` of record.js when the picture begins (without `scene`), with `drawing` and `colored` as some of `shows`
//       glides     whether it goes on evenly to how it is in the next picture. Else it stays as it is, and the next one is there at once
//       instead    what is in its place while it isn't drawn itself (Pudding's flow)
//       around     [{ ms, show: which of `shows` or null }]: what is to be seen beside it and in front of it, with lengths of its own.
//                  Both lists last exactly as long as the move: `ms`
//       shows      [{ left, up, wide, squares }] as in record.js, each there once
//       over       null, or what there is too much of for an animation that is kept: "steps", "pictures", "time", "colors" or "size" (scene-file.js)
//       mark       two short texts with a dot between them. The first is another one as soon as it stands another way at any moment of the film, or the
//                  film is longer or shorter. It is the same in every browser, and for both cuts. The second is another one as soon as a length
//                  or a picture of this cut is another one. Only the same browser gives the same: each draws the edges of what is turned its own way
//
// A new picture begins where its drawing changes, and where its movement changes direction: in between it goes evenly, and never further than
// WAY from where the move has it. Where it isn't drawn itself a picture begins whenever something looks different. None is shorter than LEAST.
// When there are too many, what differs least stays together, and more and more of it, until there are few enough.
import { LARGEST } from '../engine/made-source.js';
import { MOST } from '../engine/scene-file.js';
import { markOf } from '../engine/made-file.js';

export const STEP = 1000 / 30;                                 // ms between two moments of a film
const SHORT = 80;                                              // ms a picture is there at least
export const FINE = { pictures: 60 };
export const SMALL = { pictures: MOST.steps, shows: MOST.pictures, ms: MOST.ms, colors: MOST.colors };
// How far it may be from where the move has it: squares (also of a part, from where it usually is on it), radians of the whole companion and of a part,
// and times its size.
const WAY = { at: 0.7, turn: 0.1, joint: 0.12, size: 0.1 };
const MISS = 1.2;                                              // what a moment that shows something else than its picture costs, beside another picture
const SKIPS = 4;                                               // ... and how many of those there can be in one
const MORE = 1.3, TRIES = 24;                                  // how much more stays together with each try, and after how many of them pictures get longer
const CLOSER = 4, ENOUGH = 0.7;                                // tries to get closer to as many as there may be, and how near to that is near enough

// ---------- what is seen ----------
// The same picture without what is a single square with nothing beside it: a speck that comes and goes is no reason for a new picture.
function withoutSpecks({ wide, squares, ...rest }) {
  const high = wide ? squares.length / wide : 0, out = Uint16Array.from(squares);
  for (let at = 0; at < squares.length; at++) {
    if (!squares[at]) continue;
    const c = at % wide, r = (at - c) / wide;
    let n = 0;
    for (let y = Math.max(0, r - 1); y <= Math.min(high - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(wide - 1, c + 1); x++) if (squares[y * wide + x]) n++;
    if (n === 1) out[at] = 0;
  }
  return { ...rest, wide, squares: out };
}
const colorAt = ({ left, up, wide, squares }, x, y) => { const c = x - left, r = up - y; return c < 0 || c >= wide || r < 0 ? 0 : squares[r * wide + c] ?? 0; };
// How many squares look different in two of them: exactly as long as it's no more than `most`, and else some number above that.
function between(a, b, isNear, most) {
  let n = 0, both = 0;
  for (let at = 0; at < a.squares.length; at++) {
    const own = a.squares[at];
    if (!own) continue;
    const its = colorAt(b, a.left + at % a.wide, a.up - Math.floor(at / a.wide));
    if (its) both++;
    if ((!its || !isNear(own, its)) && ++n > most) return n;
  }
  return n + b.filled - both;
}

// What is there while the companion isn't drawn itself, from one moment to the last before it is again: for each what is in its place, and what is
// around it. In its place: what is mostly in its own colors and wasn't there before, when that is one thing most of the time (Pudding's flow).
// When it is several, each about as large as the others, they are little ones that go about by themselves, around it (Bit split up).
function splitOff(scenes, before, isOwn) {
  let whole = 0, largest = 0;
  const all = scenes.map(({ wide, squares, left, up }) => {
    const its = new Uint16Array(squares.length), rest = Uint16Array.from(squares), seen = new Uint8Array(squares.length);
    let most = 0;
    for (let from = 0; from < squares.length; from++) {
      if (!squares[from] || seen[from]) continue;
      const piece = [from];
      let own = 0, old = 0;
      seen[from] = 1;
      for (let n = 0; n < piece.length; n++) {
        const at = piece[n], c = at % wide, r = (at - c) / wide;
        if (isOwn[squares[at]]) own++;
        if (before && colorAt(before, left + c, up - r) === squares[at]) old++;
        for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) { const k = y * wide + x; if (x >= 0 && x < wide && squares[k] && !seen[k]) { seen[k] = 1; piece.push(k); } }
      }
      if (own * 2 <= piece.length || old * 2 >= piece.length) continue;
      for (const at of piece) { its[at] = squares[at]; rest[at] = 0; }
      whole += piece.length; most = Math.max(most, piece.length);
    }
    largest += most;
    return { instead: { left, up, wide, squares: its }, around: { left, up, wide, squares: rest } };
  });
  return largest * 5 >= whole * 3 ? all : scenes.map(scene => ({ instead: null, around: scene }));
}

// Pictures by number, those that look the same only once: add(picture) → its number, -1 for one with nothing in it. apart(a, b, most): how
// many squares of two of them look different, as far as it's no more than `most`.
function createShows(isNear) {
  const shows = [], ids = new Map(), known = new Map(), EMPTY = { left: 0, up: 0, wide: 0, squares: [], filled: 0 }, at = n => shows[n] ?? EMPTY;
  return {
    shows, at,
    add(picture) {
      const { left, up, wide, squares } = picture;
      let c0 = wide, c1 = -1, r0 = -1, r1 = -1;
      for (let k = 0; k < squares.length; k++) if (squares[k]) { const c = k % wide; r1 = (k - c) / wide; if (r0 < 0) r0 = r1; if (c < c0) c0 = c; if (c > c1) c1 = c; }
      if (c1 < 0) return -1;
      const its = c1 - c0 + 1, cut = new Uint16Array(its * (r1 - r0 + 1));
      for (let r = r0, k = 0; r <= r1; r++, k += its) cut.set(squares.subarray(r * wide + c0, r * wide + c1 + 1), k);
      const key = `${left + c0} ${up - r0} ${its} ${cut.join()}`;
      if (!ids.has(key)) { ids.set(key, shows.length); shows.push({ left: left + c0, up: up - r0, wide: its, squares: cut, filled: cut.reduce((n, one) => n + (one ? 1 : 0), 0) }); }
      return ids.get(key);
    },
    apart(a, b, most) {
      if (a === b) return 0;
      const key = (Math.min(a, b) + 1) * 65536 + Math.max(a, b), was = known.get(key);
      if (was && (was.isAll || was.n > most)) return was.n;
      const one = at(a), its = at(b), most2 = 2 * most + 16, least = Math.abs(one.filled - its.filled);
      // (As many more squares as one of them has, at least so many are different. That is quicker to know.)
      const n = least > most2 ? least : between(one, its, isNear, most2);
      known.set(key, { n, isAll: n <= most2 });
      return n;
    },
  };
}

// ---------- when a picture begins ----------
// moments: [{ what, goes: [number], with }]. what: which picture it is, by number, goes: where it is in all that can go evenly, null for what has
// nothing of that, with: only to one with the same it can glide. ways: how far off each of `goes` may be. LEAST: moments a picture has at least.
// Returns [{ from, to, at, glides }]: the picture shows what is there at the moment `at`. As few as there can be, and among those the nearest ones.
function picturesOf(moments, ways, LEAST) {
  const N = moments.length, best = new Float64Array(N + 1).fill(Infinity), come = new Array(N + 1);
  const isStill = (a, b) => a.what === b.what && a.with === b.with && (a.goes === b.goes || (!!a.goes && !!b.goes && a.goes.every((v, i) => v === b.goes[i])));
  // (Between two moments of a stretch in which nothing at all happens nothing begins.)
  const quiet = moments.map(() => false);
  for (let i = 1, same = 0; i < N - 1; i++) { same = isStill(moments[i], moments[i - 1]) ? same + 1 : 0; quiet[i] = same > LEAST && i !== N - LEAST && isStill(moments[i], moments[i + 1]); }
  best[0] = 0;
  for (let a = 0; a < N; a++) {
    if (best[a] === Infinity) continue;
    const tried = new Set();
    for (let s = a; s < Math.min(N, a + LEAST); s++) {
      const { what, with: whose } = moments[s], { goes } = moments[moments[a].with === whose ? a : s];
      if (tried.has(what)) continue;
      tried.add(what);
      const n = goes?.length ?? 0, low = new Float64Array(n).fill(-Infinity), high = new Float64Array(n).fill(Infinity);
      let missed = s - a, stays = true, off = 0;
      for (let b = s + 1; b <= N; b++) {
        // The picture has the moments from a to b - 1. Whether it can go on evenly to b:
        if (b - a >= LEAST && (b === N || !quiet[b]) && (N - b >= LEAST || b === N)) {
          const next = moments[b], must = b - a === LEAST || (b === N && b - a < 2 * LEAST), canGlide = !!goes && !!next?.goes && next.with === whose;
          let glides = canGlide && !(stays && goes.every((v, i) => Math.abs(next.goes[i] - v) <= ways[i])), isIn = true;
          if (glides) for (let i = 0; i < n && isIn; i++) { const slope = (next.goes[i] - goes[i]) / (b - a); isIn = slope >= low[i] && slope <= high[i]; }
          if (glides && !isIn && stays) { glides = false; isIn = true; }
          if (!glides) isIn = stays;
          if (isIn || must) {
            const cost = best[a] + 1 + MISS * missed + (isIn ? 0 : 0.3) + 0.02 * Math.min(1, off);
            if (cost < best[b]) { best[b] = cost; come[b] = { from: a, to: b, at: s, glides: glides || (!isIn && canGlide) }; }
          }
        }
        if (b === N) break;
        const one = moments[b];
        if (one.what !== what) { if (++missed > SKIPS && b - a >= LEAST && N - a >= 2 * LEAST) break; continue; }
        if (!goes) continue;
        let isOver = false;
        for (let i = 0; i < n; i++) {
          const by = one.goes[i] - goes[i], k = b - a;
          if (Math.abs(by) > ways[i]) stays = false;
          low[i] = Math.max(low[i], (by - ways[i]) / k); high[i] = Math.min(high[i], (by + ways[i]) / k);
          if (low[i] > high[i]) isOver = true;
        }
        if (isOver && !stays && b - a >= LEAST && N - a >= 2 * LEAST) break;
      }
    }
  }
  const list = [];
  if (N < LEAST) return N ? [{ from: 0, to: N, at: 0, glides: false }] : [];
  for (let b = N; b > 0; b = come[b].from) list.unshift(come[b]);
  return list;
}

// ---------- a whole film ----------
const SAME = 24;                                              // how far apart two colors are that look different: in red, green and blue together
const rgbOf = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), apartOf = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const near = colors => { const all = colors.map(rgbOf); return (a, b) => a === b || apartOf(all[a - 1], all[b - 1]) < SAME; };
const wordsOf = ({ view, left, sits, eyes, shut, off, parts }) => [view, left, sits, shut || eyes, off.join(), Object.entries(parts).filter(([, { front }]) => front).map(([part]) => part).join()].join(' ');

// All that is known of a film before it is cut, for each of its moments. It's the same for every cut of it.
export function prepare({ steps, drawings, scenes, colors }) {
  const isNear = near(colors), shows = createShows(isNear), isOwn = [], numbers = new Map(), at = new Map();
  const add = picture => shows.add(picture), numberOf = word => { if (!numbers.has(word)) numbers.set(word, numbers.size); return numbers.get(word); };
  for (const { drawing, usual } of steps) if (usual) for (const n of drawings[drawing].squares) if (n) isOwn[n] = true;
  // The parts of it that turn at any time, and those that are somewhere else on it at any time.
  const some = of => [...new Set(steps.flatMap(step => (step.usual ? of(step) : [])))], turning = some(({ joints }) => Object.keys(joints)), moving = some(({ parts }) => Object.keys(parts).filter(part => parts[part].at));
  const moments = steps.map(({ gone, scene, drawing, colored }) => ({ gone: !!gone, around: gone ? -1 : at.get(scene) ?? at.set(scene, add(withoutSpecks(scenes[scene]))).get(scene), drawing: gone ? -1 : add(drawings[drawing]), colored: colored === undefined ? -1 : add(drawings[colored]), instead: -1 }));
  for (let from = 0; from < steps.length; from++) {
    if (!steps[from].gone) continue;
    let to = from;
    while (to < steps.length && steps[to].gone) to++;
    splitOff(steps.slice(from, to).map(({ scene }) => withoutSpecks(scenes[scene])), from ? scenes[steps[from - 1].scene] : null, isOwn).forEach(({ instead, around }, i) => {
      Object.assign(moments[from + i], { instead: instead ? add(instead) : -1, around: add(around) });
    });
    from = to;
  }
  steps.forEach((step, i) => {
    const one = moments[i], { usual, view, left, drawing, at: [x, y] = [], turn, size, stretch, joints, parts } = step;
    // Somewhere it isn't drawn itself: everything that is there counts.
    if (step.gone) { Object.assign(one, { what: numberOf(`gone ${one.instead} ${one.around}`), goes: null, with: 'gone' }); return; }
    one.what = numberOf(!usual ? `drawn ${one.drawing}` : one.colored < 0 ? `usual ${wordsOf(step)}` : `colored ${one.colored} ${wordsOf(step)}`);
    one.with = `${view} ${left} ${!!usual}`;
    one.goes = [x, y, turn, size * stretch[0], size * stretch[1], ...(usual ? [...turning.map(part => joints[part] ?? 0), ...moving.flatMap(part => parts[part]?.at ?? [0, 0])] : [])];
    // (What it does where nobody sees it is no reason for a picture: there it stays as it came.)
    if (step.hidden) { const was = steps[i - 1]?.hidden ? moments[i - 1] : one; Object.assign(one, { what: numberOf('hidden'), goes: was.goes, with: was.with }); }
  });
  const ways = [WAY.at, WAY.at, WAY.turn, WAY.size, WAY.size, ...turning.map(() => WAY.joint), ...moving.flatMap(() => [WAY.at, WAY.at])];
  return { steps, moments, ways, shows, isNear, colors, words: [...numbers.keys()], mark: markOf(steps.map(stateOf)) };
}

// The same with what differs in no more than `least` squares from what was there before it as one. Else it is one of the last
// few before it, if it is near enough to that.
const LEADS = 12;
function together(moments, least, apart) {
  if (!least) return moments;
  const leads = [];
  let lead = null;
  return moments.map(one => {
    if (lead === null || apart(lead, one.what, least) > least) { lead = leads.find(other => apart(other, one.what, least) <= least) ?? one.what; if (!leads.includes(lead) && leads.unshift(lead) > LEADS) leads.pop(); }
    return lead === one.what ? one : { ...one, what: lead };
  });
}
// No more than `most` pictures, and `different` ones of them (counts(list)): with each try what is together may differ more, and be further from where
// the move has it. When that isn't enough, because it turns from one side to the other all the time, each is there for longer.
function fewEnough(moments, ways, most, different, counts, apart, shortest) {
  const cut = (least, more, long) => picturesOf(together(moments, least, apart), ways.map(way => way * more), long), fits = list => list.length <= most && counts(list) <= different;
  for (let n = 0, more = 1, least = 0, was = null; ; n++, was = [least, more], more *= MORE, least = Math.ceil(least * MORE) + 1) {
    if (n > TRIES) shortest = Math.ceil(shortest * MORE);
    const list = cut(least, more, shortest);
    if (fits(list)) return was && n <= TRIES ? asMany(list, was, [least, more]) : list;
    if (shortest > moments.length) return list;
  }
  // That may have been too much at once. Is there one in between, or with pictures that are there a little longer, that keeps more of it?
  function asMany(best, low, high) {
    const better = list => { if (fits(list) && list.length > best.length) best = list; return fits(list); };
    for (let n = 0; n < CLOSER && high[0] - low[0] > 1; n++) { const half = low.map((v, i) => (v + high[i]) / 2), at = [Math.floor(half[0]), half[1]]; if (better(cut(...at, shortest))) high = at; else low = at; }
    for (let long = shortest + 1; best.length < most * ENOUGH && long <= 2 * shortest; long++) if (better(cut(1, MORE, long))) break;
    return best;
  }
}
const howMany = list => new Set(list.filter(n => n >= 0)).size;

// Those pictures with no more than `most` colors in all of them: the nearest ones become the one of them that is used most.
function inFewColors(shows, colors, most) {
  const count = new Map();
  for (const { squares } of shows) for (const n of squares) if (n) count.set(n, (count.get(n) ?? 0) + 1);
  if (count.size <= most) return shows;
  const all = [...count].sort((a, b) => b[1] - a[1]).map(([n]) => ({ n, rgb: rgbOf(colors[n - 1]) }));
  for (let far = SAME; ; far *= MORE) {
    const kept = [], now = new Map();
    for (const one of all) { const its = kept.find(({ rgb }) => apartOf(rgb, one.rgb) < far); if (!its) kept.push(one); now.set(one.n, (its ?? one).n); }
    if (kept.length <= most) return shows.map(show => ({ ...show, squares: show.squares.map(n => now.get(n) ?? 0) }));
  }
}

// limits: { pictures: in each of the two lists, shows: different ones in each, colors: in all pictures of each, ms: as long as it may be (a longer move
// goes evenly faster) }
export function cutInto(ready, { pictures: most, shows: different = Infinity, colors: inks = Infinity, ms: longest = Infinity }) {
  const { steps, moments, ways, shows, words, colors } = ready, looks = words.map(word => { const [is, a, ...rest] = word.split(' '); return { is, a: +a, rest: rest.join(' ') }; });
  const ms = Math.min(longest, Math.round(steps.length * STEP)), time = n => Math.round(n * ms / steps.length), shortest = Math.ceil(SHORT * steps.length / ms);
  const apart = (a, b, most) => { const one = looks[a], its = looks[b]; return a === b ? 0 : one.is !== its.is || one.is === 'usual' || (one.is === 'colored' && one.rest !== its.rest) ? Infinity : shows.apart(one.a, its.a, most) + (one.is === 'gone' ? shows.apart(+one.rest, +its.rest, most) : 0); };
  const own = fewEnough(moments, ways, most, different, list => howMany(list.map(({ at }) => drawnIn(steps[at], moments[at]))), apart, shortest);
  const around = fewEnough(moments.map(one => ({ what: one.around, goes: null })), [], most, different, list => howMany(list.map(({ at }) => moments[at].around)), shows.apart, shortest);
  // (Only what is in one of the pictures is handed on.)
  const used = [], keep = (n, key) => { if (n < 0) return null; let at = used.findIndex(one => one.n === n && one.key === key); if (at < 0) at = used.push({ n, key }) - 1; return at; };
  const numberOf = n => keep(n, 'own'), besideOf = n => keep(n, 'around');
  const cut = {
    ms,
    pictures: own.map(({ from, to, at, glides }) => ({ ms: time(to) - time(from), glides, self: selfAt(steps, moments, from, at, numberOf, n => keep(n, 'usual')), instead: numberOf(moments[at].instead) })),
    around: around.map(({ from, to, at }) => ({ ms: time(to) - time(from), show: besideOf(moments[at].around) })),
  };
  // (How its usual body looks is only there to look it up. It counts for nothing, and stays as it is.)
  for (const key of ['own', 'around', 'usual']) {
    const all = used.filter(one => one.key === key), its = all.map(({ n }) => shows.at(n)), fewer = key === 'usual' ? its : inFewColors(its, colors, inks);
    all.forEach((one, i) => { one.show = fewer[i]; });
  }
  cut.shows = used.map(({ show: { filled, ...show } }) => show); cut.colors = colors;
  return { ...cut, over: overIn(cut), mark: `${ready.mark}.${markFor(cut)}` };
}
// The drawing that has to be there for it besides its usual body.
const drawnIn = ({ gone, usual }, { drawing, colored, instead }) => (gone ? instead : usual ? colored : drawing);
// How it is at the moment `at`, and where it is at the moment `from`, where its picture begins.
function selfAt(steps, moments, from, at, numberOf, usualOf) {
  if (steps[at].gone) return null;
  const { scene, covered, ...self } = steps[at], isLike = moments[from].with === moments[at].with, { at: place, turn, about, size, stretch } = isLike ? steps[from] : self;
  return { ...self, at: place, turn, about, size, stretch, ...(self.usual && isLike && { joints: steps[from].joints, parts: partsAt(steps[from].parts, self.parts) }), drawing: (self.usual ? usualOf : numberOf)(moments[at].drawing), ...(self.colored !== undefined && { colored: numberOf(moments[at].colored) }) };
}
// Its parts where the first has them, and each in front or not as the second says.
function partsAt(placed, seen) {
  const all = [...new Set([...Object.keys(placed), ...Object.keys(seen)])].map(part => [part, { ...(placed[part]?.at && { at: placed[part].at }), ...(seen[part]?.front !== undefined && { front: seen[part].front }) }]);
  return Object.fromEntries(all.filter(([, one]) => Object.keys(one).length));
}

// What of it a kept animation can't hold, with the companion in one row and what is around it in another.
function overIn({ ms, pictures, around, shows }) {
  const own = pictures.flatMap(({ self, instead }) => (self ? self.usual ? [self.colored ?? -1] : [self.drawing ?? -1] : [instead ?? -1])), beside = around.map(({ show }) => show ?? -1), lists = [own, beside];
  if (pictures.length > MOST.steps || around.length > MOST.steps) return 'steps';
  if (lists.some(list => howMany(list) > MOST.pictures)) return 'pictures';
  if (ms > MOST.ms) return 'time';
  if (lists.some(list => new Set(list.filter(n => n >= 0).flatMap(n => [...new Set(shows[n].squares)])).size > MOST.colors + 1)) return 'colors';
  return lists.flat().some(n => n >= 0 && (shows[n].wide > LARGEST || shows[n].squares.length > LARGEST * shows[n].wide)) ? 'size' : null;
}

// What a mark is made of. How it stands at a moment, without which picture that is and how much is in front of it: a browser has those its own way.
const stateOf = ({ scene, drawing, covered, colored, ...step }) => exact({ ...step, colored: colored !== undefined });
const markFor = ({ ms, pictures, around, shows, colors }) => markOf({ ms, pictures: pictures.map(exact), around, shows: shows.map(({ squares, ...one }) => ({ ...one, squares: Array.from(squares, n => colors[n - 1] ?? '').join() })) });
// (Places to a thousandth: the same move gives the same numbers, but the last digits of a sine are each browser's own.)
const exact = value => (typeof value === 'number' ? Math.round(value * 1000) / 1000 + 0 : Array.isArray(value) ? value.map(exact) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, exact(one)])) : value);
