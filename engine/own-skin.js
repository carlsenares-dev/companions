// Fits a skin somebody colored to its companion as it is drawn today. The file holds what the person saw: each drawing
// as it was, and the paint on it. Since then we may have drawn the companion anew or given it more looks.
//
//   fitSkin(skin, design) → { skin, again }
//
//   skin     as cleanOwnSkin (own-file.js) gives it; design: one of ours, or a made companion's, checked
//   → skin   what goes into design.skins under its id (skins.js, "ink": ink.js), or null: the companion has become
//            another character, in which even the plain colors would mean other parts
//   → again  what the person should look at: the keys of today's drawings that aren't the ones that were colored, and
//            "from" when the skin it was started from is gone
//   → stayed only for a companion somebody made: { kept, lost }, what is kept of today's drawings now and the keys of those
//            whose paint has no place any more (made-skin.js)
//
// There are two rules, and the design's id says which one holds (isTheirs). A companion somebody made is changed by themselves,
// stroke by stroke: whatever paint finds its place stays, in every drawing by itself (made-skin.js). Ours change behind the
// person's back, and there a drawing that lost much of its paint is better plain. The rest of this is about those.
//
// A drawing that is still the same has its paint square for square. For a changed or a new one, carry.js brings the
// paint of the kept drawing it is most like, and it's used when at least 80 % of the paint landed and 80 % of the
// drawing was found. A drawing without paint shows the plain colors. Nothing is left half painted:
//   - the main drawings are judged first and each by itself. Without its front the whole skin is plain, without its side
//     (or its left side) all drawings of that view are
//   - drawings shown quickly one after the other are judged together: all of them have their paint, or none. Those that a
//     painted main drawing is one of always keep what landed, and so do those with painted steps of its idle animation
//   - what is drawn beside the body (arms, legs, a tail, what hangs from it or lies behind it: ink.js) has paint only where
//     its front has, and only the paint kept for that very drawing. Its arms are judged as one, its legs and its tail too:
//     no painted arm beside a plain one. What only its side view shows has none when that view lost its paint, and what
//     lies behind it has it in all steps of an idle animation or in none. See limbPaint
// A drawing the person left plain stays plain, one they didn't paint stays unpainted. A look that only has another name now
// has all it had, on the body and beside it (withNewNames).
//
// In its idle animation a painted square stays, however small the paint is: the companion is seen in it all day. A step has
// its paint from the main drawing (or another step). Where a part of it is squeezed, what has no place by its letters goes
// where its surroundings went (carryAll). Where it is the same drawing in other colors, each square has its place's paint.
// A wing that is turned and folded has the paint in the same places too, measured from edge to edge (matchInPlace).
//
// Started from a skin of the companion's own ("from"), it has all that one has: drawings, things, effect, season. What the
// person chose lies over it: "under" names the colors that came along, so that whatever has colors knows them from the
// person's (skins.js: chosen, painted, that skin's, ours; seasons.js: a winter changes only what is ours). What would
// cover a choice stays behind: see uncovered.
//
// Clawd's body is a block without a drawing. What fits here is the drawing there is of it all the same (block.js), and three things
// are its own. Its body's color is called "body" in a file. Its arms and legs have the body's color where nobody says otherwise, so
// what comes out always says theirs. And its squares are all alike, so its side has the front's paint by its columns, as long as
// the file has no side: nobody painted that then, or wants it plain.
//
// Pure: nothing given to it is changed, and the same skin and design always give the same result, also when it's cut
// short: how much is compared is counted in squares, not in time (WORK, WORK_STAYING).

import { limbColors } from './arms.js';
import { asDrawing, colorsIn, isBlockDrawing, isOlder, sideOf } from './block.js';
import { carry, carryAll, likeness, matchInPlace, matchOf, sameOutline } from './carry.js';
import { NUMBERED, limbDrawings } from './drawings.js';
import { behindShown, keyShown } from './ink.js';
import { LOOK_GROUPS } from './look-groups-data.js';
import { isMadeId } from './made-name.js';
import { stayingPaint } from './made-skin.js';
import { SKINS, lookFor } from './skins.js';
import { sameInPlace, whereNow } from './stay.js';

const SIGN = 0.8, ANOTHER = 0.1;        // when paint is used, and when it's another character
const SURELY = 0.5;                     // when it's the same character, without a closer look
const ASKED = 4;                        // of how many kept drawings a drawing's paint may come
const WORK = 90000;                     // how many squares may be compared, all matches together (see Matches)
const WORK_STAYING = 6000;              // the same on what somebody made: up to twelve skins are fitted there after every stroke
const VIEWS = ['front', 'side', 'left'];

// The one place that says which rule holds for a skin that is kept: whoever fits one gives a design and nothing else. Ours have an id
// that is no made one. What somebody made has a made one, or none yet while it's being built.
const isTheirs = ({ id }) => id === undefined || isMadeId(id);
export const fitSkin = (skin, design) => fit(skin, asDrawing(design), { stays: isTheirs(design) });

// What the painted drawings of a companion give to its others as it is drawn now: key -> grid. (For whoever colors one: nothing was
// changed there, so whoever made it, a drawing nobody colored gets its paint or it doesn't.)
export const followersIn = (skin, design) => fit(skin, design).skin.ink.drawings;

// found: a Map to be filled, for whoever lets a person go on from what was found (foundIn).
function fit(given, design, { stays = false, found } = {}) {
  const isBlock = isBlockDrawing(design.body), skin = isBlock ? { ...given, colors: { ...limbColors(design.body), ...colorsIn(given) } } : given;
  const again = [], base = startOf(skin, design);
  if (skin.from !== undefined && !base) again.push('from');
  const drawn = base && lookFor(design, skin.from).design || design, { body } = drawn;
  const today = drawingsOf(body), limbs = limbsOf(body), all = new Map([...today, ...limbs]), file = new Map(Object.entries(skin.drawings)), kept = withNewNames(file, all);
  if (isBlock && !kept.has('side') && kept.get('front')?.ink && sameRows(kept.get('front').on, today.get('front'))) kept.set('side', sideOf(kept.get('front')));
  const changed = [...all.keys()].filter(key => !file.has(key) || !sameRows(file.get(key).on, all.get(key)));
  // (What is drawn as it was needs no comparing. For ours it's in the count all the same.)
  const matches = stays ? new Matches(changed.map(key => all.get(key)), WORK_STAYING) : new Matches([...today.values()]);
  if (!sameCompanion(kept, today, stays && matches)) return { skin: null, again };

  // (One from before a block had a drawing has nothing that could be looked at again.)
  if (!isBlock || !isOlder(skin)) again.push(...changed);
  const colors = colorsOf(skin, drawn, design, base), out = { ...base, label: skin.name, ...colors.chosen };
  let stayed;
  if (today.size) {
    const about = { today, limbs, steps: stepsOf(body, today), behind: behindOf(body, limbs), groups: groupsOf(design, body, today) }, inks = { colors: { ...skin.inks } };
    if (!stays) out.ink = { ...inks, plain: plainOf(skin, kept, colors.known), drawings: paintOf(kept, about, matches, found) };
    else {
      const { drawings, plain, ...more } = stayingPaint(skin, kept, about, colors.known, matches, (key, painted, animation) => brought(askFor(key, today, new Map(), painted, matches, animation)));
      out.ink = { ...inks, plain, drawings };
      stayed = more;
    }
  }
  return { skin: base ? uncovered(out, skin.colors, all) : out, again, ...(stayed && { stayed }) };
}

// What is found for each of today's drawings of the body before anything is judged: key -> { ink, best }. ink: the grid, or
// null where nothing of the paint has a place. best: where it comes from, { on, ink, match } (carry.js; no match: square for
// square). Those with a grid of their own have no best.
export function foundIn(skin, design) {
  const found = new Map();
  fit(skin, design, { found });
  return found;
}

// ---------- the companion as it is today ----------

// The companion's own skin it was started from, if it still has that one.
function startOf({ from }, { skins }) {
  const own = from !== undefined && !Object.hasOwn(SKINS, from) && !from.startsWith('my-') && Object.hasOwn(skins ?? {}, from) ? skins[from] : null;
  return own?.label ? own : null;
}

const sameRows = (a, b) => a.length === b.length && a.every((row, r) => row === b[r]);
const hasPaint = ink => ink.some(row => /[^.]/.test(row));
const blankOf = rows => rows.map(row => '.'.repeat(row.length));
// The main drawing a drawing belongs to: its view's, or what that view shows when it has none (rig.js: a left side shows the
// right one's, a side view the front).
export function mainOf(key, today) {
  const view = /^[a-z]+/.exec(key)[0];
  return VIEWS.slice(0, VIEWS.indexOf(view) + 1).findLast(one => today.has(one)) ?? view;
}

// The parts of a key: "front.shut" → { word: "front", look: "shut" }, "behind.flap.0" → { word: "behind", look: "flap",
// number: "0" }. (No look: undefined.)
export function nameOf(key) {
  const [word, ...rest] = key.split('.'), number = NUMBERED.has(word) ? rest.pop() : undefined;
  return { word, look: rest[0], number };
}
// What is kept of each drawing, by its key today. A look that is gone and one that is new, with the very same drawing in the
// same place, is a look we gave another name: the new one has what is kept of it. (Of several that could be it, one with
// paint goes first, then one with a grid. Each is somebody's once before one is taken twice. A look of the body that is
// drawn as its main one goes on having that one's paint.) today: all drawings, also those beside the body.
export function withNewNames(kept, today) {
  // (How much there is to lose: paint, squares somebody left empty, plain colors.)
  const worth = key => (isPaintedIn(kept, key) ? 2 : kept.get(key).ink ? 1 : 0), used = new Set(), all = new Map(kept);
  const gone = [...kept.keys()].filter(key => !today.has(key) && nameOf(key).look).sort((a, b) => worth(b) - worth(a) || (a < b ? -1 : 1));
  for (const [key, rows] of gone.length ? today : []) {
    const { word, look, number } = nameOf(key), isAsMain = isOfBody(key) && look && sameRows(rows, today.get(mainOf(key, today)) ?? []);
    if (!look || kept.has(key) || isAsMain) continue;
    const could = gone.filter(one => { const its = nameOf(one); return its.word === word && its.number === number && sameRows(kept.get(one).on, rows); }), was = could.find(one => !used.has(one)) ?? could[0];
    if (was) { all.set(key, kept.get(was)); used.add(was); }
  }
  return all;
}

// All drawings of a body by their keys, each view's main one first, and those beside it. (An empty square can be a space
// in ours.)
const dotted = rows => rows.map(row => row.replaceAll(' ', '.'));
export const limbsOf = body => new Map(body.kind === 'art' ? limbDrawings(body).map(([key, rows]) => [key, dotted(rows)]) : []);
const isOfBody = key => /^(front|side|left)([.@]|$)/.test(key);
export function drawingsOf(body) {
  const all = new Map(), add = (key, drawing) => { if (drawing?.art?.length) all.set(key, dotted(drawing.art)); };
  if (body.kind !== 'art') return all;
  for (const [view, part] of [['front', body], ['side', body.side], ['left', body.side?.left]]) {
    add(view, part);
    for (const [look, drawing] of Object.entries(part?.variants ?? {})) add(`${view}.${look}`, drawing);
    for (const [size, drawing] of Object.entries(part?.sized ?? {})) add(`${view}@${size}`, drawing);
  }
  return all;
}

// What its idle animation shows one after the other, for each view: { view, keys, byPlace, turns }.
//   keys       its steps as the rig finds them. Its main drawing can be one drawn for just that size, but not where a body
//              is resized with care: then those are never shown while an idle animation runs (carefulFit in careful.js)
//   byPlace    true: their letters say nothing about which square is which, a square is the one in the same place. So it is
//              where all of them are the main drawing in other colors (Qubit, Lull), and where what lies behind a companion
//              turns and folds (Camelia's wings). On a body, steps so unlike each other with other outlines are different
//              drawings
//   turns      true: it can turn and fold. Whoever asks about something beside a body says so in the cycle ("turns")
export function stepsOf(body, today) {
  if (!body.cycle) return [];
  const turns = !!body.cycle.turns, sized = view => (body.fit === 'careful' ? [] : [...today.keys()].filter(key => key.startsWith(`${view}@`)));
  return VIEWS.map(view => {
    const keys = [...new Set(body.cycle.variants.flatMap(look => [keyShown(body, view, look), ...(look ? [] : sized(view))]))].filter(key => today.has(key));
    return { view, keys, byPlace: areByPlace(today.get(mainOf(view, today)), keys.filter(key => !key.includes('@')).map(key => today.get(key)), turns), turns };
  });
}
// The same outline square for square (unless it turns), and one of them less alike than SIGN. (Those with fewest letters in
// their places are looked at. Where most are, the letters do say which square is which.)
function areByPlace(main, steps, turns) {
  if (!main || !(turns || steps.every(rows => sameOutline(main, rows)))) return false;
  const all = count(main), changed = steps.map(rows => ({ rows, n: samePlaces(main, rows) })).filter(({ n }) => n < SIGN * all);
  return changed.sort((a, b) => a.n - b.n).slice(0, ASKED).some(({ rows }) => likeness(main, rows) < SIGN);
}

// The steps by their keys, each with all of its animation: key -> { keys, byPlace, turns }. (A view can show drawings of
// another one, so that two views are one animation.)
export function idleOf(steps) {
  const animations = joined(steps.map(({ keys }) => keys));
  return new Map([...animations].map(([key, keys]) => [key, { keys, ...Object.fromEntries(['byPlace', 'turns'].map(name => [name, steps.some(one => one[name] && one.keys.includes(key))])) }]));
}
// Lists of keys, those with a key in common made one: key -> the set it is in.
export function joined(lists) {
  const sets = new Map();
  for (const list of lists) {
    const whole = new Set(list.flatMap(key => [...(sets.get(key) ?? [key])]));
    for (const key of whole) sets.set(key, whole);
  }
  return sets;
}
// The same for what lies behind it there: for each view the keys of all that its steps show. (Not every step has to have
// something there.)
export function behindOf(body, limbs) {
  if (!body.cycle) return [];
  return VIEWS.map(view => {
    const keys = body.cycle.variants.flatMap(look => { const { word, list } = behindShown(body, view, look); return list.map((_, i) => `${word}.${i}`); });
    return [...new Set(keys)].filter(key => isDrawn(key, limbs));
  });
}

// Lists of keys: the drawings that are judged together. Each drawing is in one list at most.
const PICTURE = /^([a-z]+\.my-[a-z0-9]{12})-\d+$/;                  // a look that is a picture of somebody's own animation
export function groupsOf(design, body, today) {
  // The steps of its idle animation, and the looks that go on under.
  const lists = [], plays = new Map();
  if (body.cycle) for (const view of VIEWS) {
    const keys = [...body.cycle.variants, ...(body.cycle.under ?? [])].map(look => `${view}.${look}`);
    if (keys.some(key => today.has(key))) lists.push(keys.map(key => (today.has(key) ? key : mainOf(view, today))));
  }
  for (const key of today.keys()) {
    const [, play] = PICTURE.exec(key) ?? [];
    if (play) { if (!plays.has(play)) plays.set(play, []); plays.get(play).push(key); }
  }
  if (Object.hasOwn(LOOK_GROUPS, design.id)) lists.push(...LOOK_GROUPS[design.id]);
  const groups = joined([...lists, ...plays.values()].map(list => list.filter(key => today.has(key))));
  return [...new Set(groups.values())].map(group => [...group]);
}

// ---------- how alike two drawings are ----------

export const count = rows => { let n = 0; for (const there of lettersOf(rows).values()) n += there; return n; }, sizeOf = rows => rows.length * (rows[0]?.length ?? 0);

// How often each letter is in a drawing.
const letters = new WeakMap();
function lettersOf(rows) {
  if (!letters.has(rows)) {
    const counts = new Map();
    for (const row of rows) for (const ch of row) if (ch !== '.') counts.set(ch, (counts.get(ch) ?? 0) + 1);
    letters.set(rows, counts);
  }
  return letters.get(rows);
}
// They can't be more alike than this: a square is only found where its letter is.
export function atMost(from, to) {
  let n = 0;
  for (const [letter, there] of lettersOf(from)) n += Math.min(there, lettersOf(to).get(letter) ?? 0);
  return n / (count(from) || 1);
}

// Finds the places of squares, but not of any number: comparing 40 large drawings in every way takes seconds. Each of
// today's drawings (all: those that have to ask) can always ask one kept drawing (`must`), more of them only as long as the work
// that there may be lasts.
class Matches {
  constructor(all, work = WORK) { this.left = work - all.reduce((sum, rows) => sum + sizeOf(rows), 0); }
  lasts(to) { return sizeOf(to) <= this.left; }
  // Whether there is time for so many squares more. Then it's gone.
  takes(squares) {
    if (squares > this.left) return false;
    this.left -= squares;
    return true;
  }
  // The match, and how alike they are: the share of the squares of one that are found in the other, for both, and the
  // smaller of the two. (likeness in carry.js looks for each in the other. That's twice the time and hardly ever another
  // order.) Null when there's no more time for it.
  of(from, to, must = false) {
    if (!must && !this.takes(sizeOf(to))) return null;
    const match = matchOf(from, to), places = match.filter(place => place >= 0);
    return { match, like: Math.min(places.length / (count(to) || 1), new Set(places).size / (count(from) || 1)) };
  }
}
// Whether as much as SIGN of either drawing is in the other. match: matchOf(from, to). The other way is only looked for when
// that doesn't say it: where a part is squeezed, two squares are one in the smaller drawing, and the second isn't found.
export function areAlike(from, to, match, matchBack = matchOf) {
  const found = match.filter(place => place >= 0);
  if (found.length < SIGN * count(to)) return false;
  if (new Set(found).size >= SIGN * count(from)) return true;
  return (matchBack(to, from)?.filter(place => place >= 0).length ?? 0) >= SIGN * count(from);
}

// By its front, or by the first main drawing both have when there's none of it. Without any there is nothing to compare.
// (matches: only for what somebody made. It may have got other colors, too. Its letters say little then, but it is the same one.
// Turned around or upside down it is the same one too, and a quick look says so: what looking closely takes is left for its
// paint then. Where there is no time for more, some of it in its place is enough. Without that it's always looked at closely, or a
// skin would go.)
function sameCompanion(kept, today, matches) {
  const view = VIEWS.find(view => kept.has(view) && today.has(view)), from = kept.get(view)?.on, to = today.get(view);
  if (!view || sameRows(from, to)) return true;
  if (matches) {
    const { like } = whereNow(from, to);
    if (like >= SURELY || [from.map(row => [...row].reverse().join('')), from.toReversed()].some(rows => sameInPlace(rows, to).like >= SURELY)) return true;
    if (!matches.takes(2 * sizeOf(to)) && like >= ANOTHER) return true;
  }
  // (Mostly it's the same one with a few squares changed. Where so much of both was found one way, the other way is no
  // question, and looking for it takes as long again.)
  const found = matchOf(from, to).filter(place => place >= 0);
  return Math.min(found.length / count(to), new Set(found).size / count(from)) >= SURELY || likeness(from, to) >= ANOTHER;
}

// How many squares have the same letter in the same place.
function samePlaces(a, b) {
  let n = 0;
  for (let r = Math.min(a.length, b.length) - 1; r >= 0; r--) {
    const x = a[r], y = b[r];
    for (let c = Math.min(x.length, y.length) - 1; c >= 0; c--) if (x.charCodeAt(c) === y.charCodeAt(c) && x.charCodeAt(c) !== 46) n++;
  }
  return n;
}

// ---------- the paint ----------

// The grid for each of today's drawings that gets paint. limbs: those beside the body. steps, behind, groups: see stepsOf,
// behindOf, groupsOf.
function paintOf(kept, { today, limbs, steps, behind, groups }, matches, found) {
  // (Main drawings first, then by their keys: which of two that are as much alike counts isn't for the file's order to say.)
  const rank = key => (VIEWS.includes(key) ? VIEWS.indexOf(key) : VIEWS.length), first = (a, b) => rank(a) - rank(b) || (a < b ? -1 : 1);
  const painted = [...kept].filter(([key, { ink }]) => isOfBody(key) && ink && hasPaint(ink)).sort(([a], [b]) => first(a, b)), given = new Map(), idle = idleOf(steps);
  const ask = key => {
    if (!given.has(key)) { given.set(key, askFor(key, today, kept, askedFor(key), matches, idle.get(key))); found?.set(key, given.get(key)); }
    return given.get(key);
  };
  const isPainted = key => !!ask(key).ink && hasPaint(ask(key).ink);
  // (Those that nothing below asks for, as last: a view that is plain. How much is compared must stay the same for the others.)
  const askRest = () => { if (found) for (const key of [...today.keys()].sort(first)) ask(key); };
  // The painted drawings one can have its paint from. A step of an idle animation asks only those of its animation: the main
  // one as it is painted today and the other steps. What comes from anywhere else would go on and off with that step.
  function askedFor(key) {
    const main = mainOf(key, today), animation = idle.get(key);
    if (!animation || key === main || !today.has(main) || !ask(main).ink) return painted;
    const steps = painted.filter(([one]) => one !== main && animation.keys.has(one));
    return isPainted(main) ? [[main, { on: today.get(main), ink: ask(main).ink }], ...steps] : steps;
  }

  // The main drawings. `plain`: the views without paint.
  const mains = VIEWS.filter(view => today.has(view)), plain = new Set(mains.filter(view => !clears([ask(view)])));
  if (plain.has('front')) { askRest(); return {}; }

  // Then all others, each with those it is judged with. (A group without the main drawing can have the steps of its idle
  // animation: Medusa never stands still. With paint they hold it as a main drawing does, or a freckle that one of her
  // 20 other looks has no place for would be on none. Without either, one that has nothing leaves all others without, or it would
  // show its plain colors for a moment between them.)
  const others = [...today.keys()].filter(key => !mains.includes(key) && !plain.has(mainOf(key, today))).sort(first), together = new Map(groups.flatMap(group => group.map(key => [key, group]))), done = new Set();
  for (const key of others) {
    if (done.has(key)) continue;
    const group = together.get(key) ?? [key], members = others.filter(one => group.includes(one));
    const counts = new Map(members.map(one => [one, ask(one)])), standing = members.filter(one => idle.has(one));
    const fits = some => some.every(one => counts.get(one).ink) && clears(some.map(one => counts.get(one)));
    const isStanding = standing.some(isPainted), judged = members.filter(one => isStanding || !idle.has(one) || !counts.get(one).ink);
    const held = group.some(one => mains.includes(one) && !plain.has(one) && isPainted(one)) || (isStanding && fits(standing));
    if (!held && !fits(judged)) for (const one of judged) given.set(one, NONE);
    for (const one of members) done.add(one);
  }
  askRest();
  // (In today's order, so that the same skin always reads the same.)
  const out = Object.fromEntries([...today.keys()].filter(key => !plain.has(mainOf(key, today)) && given.get(key)?.ink).map(key => [key, given.get(key).ink]));

  // Last, what is seen all day: an idle animation of which some steps have a grid and others lost theirs would go on and off
  // between paint and plain colors. Its view is plain then, and all of it when that isn't enough: a view can also show
  // drawings of another one. (So it is with a step that was kept plain. The file doesn't say whether somebody wanted that
  // or too little of the paint found its place there.)
  const flashes = keys => keys.some(key => out[key]) && keys.some(key => !out[key]);
  for (const { view, keys } of steps) {
    if (!flashes(keys)) continue;
    for (const key of Object.keys(out)) if (/^[a-z]+/.exec(key)[0] === view) delete out[key];
    if (view === 'front' || flashes(keys)) return {};
  }
  // (What a view shows when it has no main drawing of its own: mainOf.)
  const lost = view => isPaintedIn(kept, mainOf(view, kept)) && !out[mainOf(view, today)];
  return { ...out, ...Object.fromEntries(limbPaint(kept, { limbs, behind, lost: new Set(VIEWS.filter(lost)) }, matches)) };
}
const isPaintedIn = (kept, key) => !!kept.get(key)?.ink && hasPaint(kept.get(key).ink);

// The paint of what is drawn beside the body: [[key, grid], ...]. Each drawing gets its own back, or what lands of it. All
// arms are judged as one, all legs, and a tail with its tip; what hangs from it or lies behind it each by itself. They have
// none when too little of it lands, when one the person painted is still there and gets nothing, and when a new one, which
// nobody could paint, shows right beside a painted one.
//   lost     the views whose main drawing was painted and has no paint now. What only such a view shows has none either: no
//            painted tail on a plain body. (What both show, "arm" and "leg", goes with the front.)
//   behind   what the steps of an idle animation show behind it, for each view. Where some of these drawings have a grid
//            and others don't, it would go on and off: nothing in that view behind it has paint then. A step that is kept as
//            plain counts too: the file doesn't say whether somebody wanted that, or never came to that step
const wordOf = key => key.split('.')[0];
const partOf = key => /arm|leg|tail/i.exec(wordOf(key))?.[0].toLowerCase() ?? key;
const onlyIn = key => { const word = wordOf(key); return word.startsWith('left') ? 'left' : /^(side|tail)|Side$/.test(word) ? 'side' : null; };
const isDrawn = (key, limbs) => limbs.has(key) && count(limbs.get(key)) > 0;
function limbPaint(kept, { limbs, behind, lost }, matches) {
  const isPainted = key => isPaintedIn(kept, key), isNew = key => !kept.has(key) && isDrawn(key, limbs), parts = new Map(), given = new Map();
  for (const key of limbs.keys()) {
    const part = parts.get(partOf(key)) ?? parts.set(partOf(key), new Map()).get(partOf(key));
    part.set(key, askFor(key, limbs, kept, isPainted(key) ? [[key, kept.get(key)]] : [], matches));
  }
  for (const part of parts.values()) {
    const gone = [...part].some(([key, { ink }]) => isPainted(key) && !ink), split = besides([...part.keys()]).some(keys => keys.some(isPainted) && keys.some(isNew));
    if (!gone && !split && clears([...part.values()])) for (const [key, { ink }] of part) if (ink && !lost.has(onlyIn(key))) given.set(key, ink);
  }
  for (const keys of behind) {
    if (!keys.some(key => given.has(key)) || keys.every(key => given.has(key))) continue;
    for (const key of [...given.keys()]) if (wordOf(key) === wordOf(keys[0])) given.delete(key);
  }
  return [...limbs.keys()].filter(key => given.has(key)).map(key => [key, given.get(key)]);
}
// Lists of those that show right beside each other: both arms, all legs, a tail and its tip. (A look that draws only one of
// these two anew has the other as always: "tail.open" with "tailTip".)
function besides(keys) {
  const all = word => keys.filter(key => wordOf(key) === word), lists = [['arm', 'armR'], all('leg'), all('legSide'), ['tail', 'tailTip']];
  for (const words of [['tail', 'tailTip'], ['leftTail', 'leftTailTip']]) {
    const looks = new Set(words.flatMap(all).filter(key => key.includes('.')).map(key => key.slice(key.indexOf('.') + 1)));
    for (const look of looks) lists.push(words.map((word, i) => (keys.includes(`${word}.${look}`) ? `${word}.${look}` : ['tail', 'tailTip'][i])));
  }
  return lists.map(list => list.filter(key => keys.includes(key)));
}

// ink: the grid, or null for plain colors. The counts are carry's; without any there is nothing to judge.
const NONE = { ink: null, painted: 0, landed: 0, squares: 0, placed: 0 };
function clears(all) {
  const sum = part => all.reduce((n, one) => n + one[part], 0);
  return sum('landed') >= SIGN * sum('painted') && sum('placed') >= SIGN * sum('squares');
}
const asKept = (ink, rows) => {
  const painted = count(ink), squares = count(rows);
  return { ink: [...ink], painted, landed: painted, squares, placed: squares };
};

// What one of today's drawings would get. painted: those it can have it from; animation: see idleOf, for a step of one.
function askFor(key, today, kept, painted, matches, animation) {
  const rows = today.get(key), own = kept.get(key), main = mainOf(key, today), isStep = animation && key !== main;
  if (own?.plain) return NONE;
  if (own && sameRows(own.on, rows)) return asKept(own.ink, rows);
  if (own && !hasPaint(own.ink)) return { ...NONE, ink: blankOf(rows) };
  if (isStep && !painted.length) return { ...NONE, ink: blankOf(rows) };   // (as unpainted as its main one)
  const there = animation?.byPlace && inItsPlace(key, main, rows, kept, painted.filter(([one]) => animation.keys.has(one)), animation.turns);
  if (there && sameOutline(there.on, rows)) return asKept(there.ink, rows);
  if (there) { const match = matchInPlace(there.on, rows), all = carryAll(there.on, there.ink, rows, match); return asStep({ ...all, placed: all.squares, best: { ...there, match } }); }

  const best = mostLike([key, main], rows, painted, matches);
  if (!best) return NONE;
  const got = best.match ? carry(best.on, best.ink, rows, best.match) : asKept(best.ink, rows);
  if (isStep && got.landed < got.painted && areAlike(best.on, rows, best.match, (from, to) => matches.of(from, to)?.match)) return asStep({ ...carryAll(best.on, best.ink, rows, best.match), best });
  return { ...got, ...(!got.landed && { ink: null }), best };       // (nothing landed: the plain colors are nearer to it)
}
// Its grid with a blank for each square nothing was found for, or null (made-skin.js).
function brought({ ink, best }) {
  const w = ink?.[0].length;
  return ink && best?.match ? ink.map((row, r) => Array.from(row, (ch, c) => (ch === '.' && best.match[r * w + c] < 0 ? ' ' : ch)).join('')) : ink;
}
// (None of it landed: that spot isn't in this step, and nothing says that the step isn't the same thing.)
const asStep = got => (got.landed ? got : { ...got, painted: 0 });

// For a step whose letters don't say which square is which: the painted drawing of its animation whose paint it has in the
// same places, one with the same outline unless it turns. Its own comes first, then the main one, so the paint is the same
// in all steps. But where its own was drawn otherwise and has paint of its own, that is looked for by its letters.
function inItsPlace(key, main, rows, kept, painted, turns) {
  const own = kept.get(key), same = new Map(turns ? painted : painted.filter(([, { on }]) => sameOutline(on, rows)));
  if (own && !same.has(key) && !sameRows(own.ink, kept.get(main)?.ink ?? [])) return null;
  return same.get(key) ?? same.get(main) ?? [...same.values()][0];
}

// The kept painted drawing most like it, with the match: { on, ink, match }, no match when they are the same.
// Asked are the one with its key, the main one of its view, and those with most squares in the same place.
function mostLike(names, rows, painted, matches) {
  const first = names.flatMap(name => painted.filter(([one]) => one === name));
  const same = [...first, ...painted].find(([, { on }]) => sameRows(on, rows));
  if (same) return { ...same[1] };
  const more = matches.lasts(rows) ? painted.filter(one => !first.includes(one)) : first.length ? [] : painted;
  const rest = more.map(one => ({ one, n: samePlaces(one[1].on, rows) })).sort((a, b) => b.n - a.n);
  const asked = [...new Set(first), ...rest.slice(0, 2).map(({ one }) => one)].slice(0, ASKED);
  let best = null;
  asked.forEach(([, { on, ink }], i) => {
    if (best && atMost(on, rows) <= best.like) return;
    const got = matches.of(on, rows, i === 0);
    if (got && (!best || got.like > best.like)) best = { on, ink, ...got };
  });
  return best;
}

// ---------- the colors ----------

// known: the letters and limbs with a color today. chosen: the person's choices for those, over the skin it was started
// from; under: which of its colors are that one's.
const EYES = ['white', 'iris', 'lid'], NAMES = new Set(['palette', 'main', 'keep', 'paint', 'under', 'tones', 'opacity', 'reads', 'style', 'kind']);
function colorsOf(skin, { body, items }, design, base) {
  const limbs = Object.keys(limbColors(body)), drawn = lettersIn([body, items, base?.extra]);
  const known = new Set([...limbs, ...Object.keys({ ...body.palette, ...design.body.palette, ...base?.colors }).filter(key => drawn.has(key))]);
  const mine = Object.fromEntries(Object.entries(skin.colors).filter(([key]) => known.has(key))), under = Object.keys(base?.colors ?? {}).filter(key => !Object.hasOwn(mine, key));
  const colors = { ...base?.colors, ...mine };
  return { known, chosen: { colors, ...(under.length && { under }), ...chosenEyes(skin.colors, body, design, base) } };
}

export function chosenEyes(choices, body, design, base) {
  const eyes = { ...base?.eyes }, seen = body.eyes && body.eyes.style !== 'none', { eye, iris } = choices;
  if (seen) for (const key of EYES) if (Object.hasOwn(choices, key)) eyes[key] = choices[key];
  // The dark of its eyes is one color, "eye", where our design has no "iris" beside it: one from the skin it was started
  // from doesn't go over it. And a second square on top of an eye ("glow") goes with the rest of it.
  if (seen && eye && !iris && !design.body.eyes?.iris) eyes.iris = eye;
  if (seen && (iris ?? eye) && (eyes.glow ?? body.eyes.glow)) eyes.glow = iris ?? eye;
  return { ...(seen && eye && { eye }), ...(Object.keys(eyes).length && { eyes }) };
}

// The skin without what came along from ours and would hide what the person chose: sunglasses over eyes in a color of their
// choice, and the colors it turns to by itself ("edges": edgecolors.js) when a letter they chose or painted would turn.
function uncovered({ wear, edges, ...skin }, chosen, today) {
  if (wear?.glasses && ['eye', 'iris', 'white'].some(key => Object.hasOwn(chosen, key))) { const { glasses, ...rest } = wear; wear = Object.keys(rest).length ? rest : null; }
  if (edges) {
    const { drawings = {}, plain = {} } = skin.ink ?? {}, touched = new Set([...Object.keys(chosen), ...Object.keys(plain)]);
    for (const [key, ink] of Object.entries(drawings)) today.get(key).forEach((row, r) => [...row].forEach((letter, c) => { if (ink[r][c] !== '.') touched.add(letter); }));
    if (edges.some(swap => Object.keys(swap).some(letter => touched.has(letter)))) edges = null;
  }
  return { ...skin, ...(wear && { wear }), ...(edges && { edges }) };
}

// The letters something is drawn with: those in rows, and in every field that names one ("letter": "R", "colors": ["@R"],
// "white": "@K").
// (Rather one too many: a choice for a letter nobody sees does no harm.)
function lettersIn(value, out = new Set()) {
  for (const [key, inner] of Object.entries(value ?? {})) {
    if (NAMES.has(key) || (key === 'variants' && Array.isArray(inner))) continue;
    if (typeof inner === 'object') lettersIn(inner, out);
    else if (typeof inner === 'string' && inner[0] !== '#' && (Array.isArray(value) || /^(@~?)?.$/u.test(inner))) for (const ch of inner.replace(/^@/, '')) out.add(ch);
  }
  return out;
}

// A letter's color where there is no paint square by square: the paint on more than half of its squares in front, as the
// person saw them; from the side for letters the front doesn't have.
export function plainOf(skin, kept, known) {
  const plain = {}, seen = new Set();
  for (const view of ['front', 'side']) {
    const counts = new Map(), drawing = kept.get(view);
    drawing?.on.forEach((row, r) => [...row].forEach((letter, c) => {
      if (letter === '.' || seen.has(letter)) return;
      if (!counts.has(letter)) counts.set(letter, new Map());
      const ink = drawing.ink?.[r][c] ?? '.', of = counts.get(letter);
      of.set(ink, (of.get(ink) ?? 0) + 1);
    }));
    for (const [letter, of] of counts) {
      seen.add(letter);
      const all = [...of.values()].reduce((sum, n) => sum + n, 0), [ink] = [...of].find(([, n]) => 2 * n > all) ?? ['.'];
      if (ink !== '.' && known.has(letter)) plain[letter] = skin.inks[ink];
    }
  }
  return plain;
}
