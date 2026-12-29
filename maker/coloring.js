// Somebody colors a companion: its state, everything that can be done to it, undo, and the skin that comes out. There
// is no page in it, a screen asks and shows.
//
//   const coloring = openColoring(design, { id: newMadeId(), name: 'Sunset' });
//   coloring.choose(['H', 'h'], '#c8503a');                   // its hair, both shades
//   coloring.paint('front', [[6, 9], [7, 9]], '#ff5fa2');     // two squares
//   coloring.drawings();                                      // all its drawings: what followed, what is unsure
//   shown.skins[id] = coloring.worn();                        // for the preview, a copy of the design
//   const skin = coloring.result();                           // for the file (writeSkin in engine/own-file.js)
//
// design: one of ours or a made companion's, checked; it's never changed. A made one's brings the names of its colors ("names" of its
// source, engine/made-source.js), and a skin notes those of the letters it knows ("of"): so it says for good which thing each of its
// colors is for. What is colored is one of three:
//   skin        one that is kept, as cleanOwnSkin (engine/own-file.js) gives it. Its id and its name stay.
//   from        the key of one of the companion's skins to start from. One with only colors gives its colors, as if they
//               had been chosen, and moving says that its effect stays behind. One with more (drawings, things, a hat,
//               see-through parts, a winter) is named in the result, and its drawings are the ones that are colored.
//   neither     the companion as it is
// id, name: for a new one. The id has to be a made one (newMadeId in engine/made-file.js), or no file takes the result.
//
// What a coloring has besides its functions, all about how it was opened:
//   moving      true: the skin it starts from moves (gold, rainbow), and only its still colors came along
//   lost        a kept skin's drawings whose paint has no place any more, by their keys: we drew them anew, or have
//               them no longer (one that only got another name keeps its paint)
//   another     true: a kept skin doesn't fit any more, the companion became another character. It starts from the colors
//               chosen in it, with nothing painted, and result().fresh is true: it's a new skin beside the old one
//
// drawings() → [{ key, on, ink, state, group }], every drawing the companion has, the front first:
//   key         as in a skin's file: "front", "side", "front.shy", "side@10x6", ... and what is drawn beside the body: "arm",
//               "legSide", "tail.sit", "behind.flap.0", ... (limbDrawings in engine/drawings.js)
//   on          its rows of letters, "." for an empty square
//   ink         the paint on it, a grid of the same size: a letter of worn().ink.colors, or "." for a square with its own
//               color. null for plain colors
//   state       "painted"  somebody worked on it. The front always is, and so is each limb as the front shows it (FIRST below)
//               "follows"  its paint comes from the painted ones, and goes on coming from them
//               "unsure"   it would follow, but too little of the paint finds its place: plain colors
//               "plain"    plain colors, because the person wants them there. For all steps of an idle animation when it's
//                          wanted for one, and for a painted one that the engine shows plain because of such a one
//                          (Opened again, one that would be unsure anyway is unsure, unless one of its group isn't seen
//                          painted because of it: the file has the same for both.)
//   group       the keys shown quickly one after the other with it, and its own. They are judged together
// Plain colors: each letter has the color chosen for it, else the paint most of its squares in front have.
//
// These change it. Each is one step for undo and answers whether anything changed; what makes no sense changes nothing.
//   paint(key, squares, color)   squares: [[column, row], ...], empty ones are passed over. null: their own color again
//   choose(letters, color)       one thing in another color: letters of its palette or names of its parts (PARTS below).
//                                The one with most squares gets it, the others stay as much lighter or darker as they
//                                are in ours. null: ours again
//   setPlain(key, on)            plain colors there, or what was there before
//                                (For all steps of the idle animation in that view when it is one of them, the main drawing
//                                too when it is shown in it: a single one would go on and off.)
//   colorToo(key)                an "unsure" one, with all unsure ones of its group: whatever paint was found for it before
//                                it was judged, to go on with. A square nothing was found for gets the paint its plain
//                                color comes from, so it stays as it was seen. A letter with a color chosen for it stays
//                                unpainted there, so that a later choice still changes it
//   rename(text)                 a text that shows nothing is no name
//   step()                       with byStep, everything since the last call is one step for undo
//   undo(), redo()               can() → { undo, redo }
//
// Where paint goes:
//   - What follows is for fitSkin (engine/own-skin.js) alone to say: it gets the painted drawings and brings their paint
//     to all others. The front is one of them also without any paint. Nothing is painted: they follow, unpainted.
//   - What is drawn beside the body is colored like the body. An arm as the front shows it is the front of the arm seen from
//     the side, a wing the front of the same wing in another step (familyOf). fitSkin gets each such family as a small
//     companion of its own, and nothing goes from one family to another. Two arms or legs that are the very same drawing
//     are painted as one.
//   - A stroke also goes on into drawings that are painted themselves, but only onto squares that had the same paint as
//     the stroke's square before it, so what was corrected there stays. From the front into all of them, from a side into
//     those of that side, from any other into the rest of its group, never into a main drawing.
//   - An eraser takes back there what strokes on this drawing did, and no more: what a person painted there by hand is there
//     again (`own`). A part that was painted as a whole goes as a whole, with the squares that have no place of their own.
//   - The first stroke on a drawing makes what is seen there its own paint. From then on it no longer follows.
//   - A stroke is always seen where it was made. Those that show plain colors because they are unsure and that the engine
//     judges together with it have their plain colors as paint in the file (`propped`), or it would show all of them plain.
//     Those that somebody wanted plain get them as their own paint where it needs that.
//   - In an idle animation a painted square has a place in every step, on the body and on what lies behind it, as fitSkin
//     finds it (strays and nearest in engine/carry.js): the tip of a wing that folds is on the nearest square of the folded
//     one. A stroke on one of its steps, the eraser's too, is for all of them but the main drawing. Two squares that are one
//     in a narrower step get what that one gets. (What has nothing near it in that step isn't seen there, and stays.)
//   - Plain drawings give no paint and get none.
//
// result() is the skin for the file, or { problem }: "unchanged" (a new one like the one it started as) or "colors" (more
// than 64 in it). A kept one that nobody changed is the very object that came in, also when we drew the companion anew
// since. One on a companion somebody made that only got another name is what came in with that name: a color in it can wait for
// something that isn't there now (counted in source.js), and nothing of that is seen here. worn() is what the engine draws for the
// skin as it is now, so what is seen is what is kept.
//
// What is given out belongs to the coloring: read it, don't write to it.

import { limbColors } from '../engine/arms.js';
import { asDrawing, colorsFor, colorsIn, isBlockDrawing, sidePlaces } from '../engine/block.js';
import { carry, carryAll, matchInPlace, matchOf, nearest, sameOutline, strays } from '../engine/carry.js';
import { lightness, ramp } from '../engine/color.js';
import { PAINT_LETTERS, isLetter } from '../engine/design-check.js';
import { cleanName } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { namesOf } from '../engine/own-file.js';
import { areAlike, behindOf, chosenEyes, drawingsOf, fitSkin, followersIn, foundIn, groupsOf, idleOf, limbsOf, mainOf, nameOf, plainOf, stepsOf, withNewNames } from '../engine/own-skin.js';
import { SKINS, lookFor } from '../engine/skins.js';
import { createHistory } from './source.js';

const VIEWS = ['front', 'side', 'left'], EYES = ['white', 'iris', 'lid'];
const EMPTY = '.';
// The names of what has a color without a letter. A companion has some of them.
export const PARTS = ['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet', 'eye', ...EYES];
// How many states keep what was worked out for them. (An older one is worked out again when undo comes back to it.)
const KEPT = 24;
// How many strokes wait at most before they go on into the other painted drawings.
const WAITING = 10;

const viewOf = key => /^[a-z]+/.exec(key)[0];
const isSolid = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
const sameColor = (a, b) => a.toLowerCase() === b.toLowerCase();
const blankOf = rows => rows.map(row => EMPTY.repeat(row.length));
const isPainted = rows => !!rows && rows.some(row => /[^.]/.test(row));
const mapRows = (rows, change) => rows.map((row, r) => Array.from(row, (ch, c) => change(ch, c, r)).join(''));
const inRows = (signs, rows) => rows.map((row, r) => signs.slice(r * row.length, (r + 1) * row.length).join(''));
const without = (set, keys) => new Set([...set].filter(one => !keys.includes(one)));

export function openColoring(given, { skin, from, id, name, byStep = false } = {}) {
  // (Of a block, Clawd's body, it's the drawing that is colored: engine/block.js.)
  const design = asDrawing(given), isBlock = isBlockDrawing(design.body);
  const start = skin ? { from: skin.from } : startAt(design, from), it = figureOf(design, start.from), about = skin ? { id: skin.id } : { id };
  if (it.from !== undefined) about.from = it.from;
  const ways = new Map(), followed = new Map(), worked = new Map();

  // A state is never changed, every action makes a new one:
  //   name, colors, inks   as in the file. (A letter of inks can have no square any more.)
  //   grids                key -> the paint of each drawing somebody worked on; hidden while it's in `plain`
  //   own                  key -> of that, what was painted there by hand. (Not of FIRST ones: no stroke goes on into them.)
  //   plain                the keys of those that have to show plain colors
  //   waiting              the last strokes, all on one drawing, that didn't go on into the other painted ones yet:
  //                        { key, grids: what it was before them and after each }, or null. See wentOn.
  const bare = { name: cleanName(skin ? skin.name : name) || 'Unnamed', colors: {}, inks: {}, grids: new Map(), own: new Map(), plain: new Set(), waiting: null };
  for (const [key, one] of it.about) if (one.isFirst) bare.grids.set(key, blankOf(it.today.get(key)));
  const kept = skin && openKept(), first = kept?.state ?? { ...bare, colors: start.colors ?? {} };
  const history = createHistory(first);
  let current = first;
  function step() {
    if (history.now() === current) return false;
    history.push(current);
    return true;
  }
  function go(move) { const was = current; current = move(); return current !== was; }
  let begun;                                                          // (the skin it is before anything is done)

  return {
    moving: !!start.moving, lost: kept?.lost ?? [], another: !!kept?.another,
    hasIris: Object.hasOwn(it.ours, 'iris'),
    drawings: () => workOut(current).drawings,
    worn: () => workOut(current).worn,
    // The eyes while trying a color, with the choices already made for the rest of them.
    trialEyes: choices => chosenEyes({ ...current.colors, ...choices }, it.body, design, ownSkin(design, it.from)),
    result: () => resultOf(current),
    paint, choose, setPlain, colorToo, rename, step,
    undo: () => go(history.undo),
    redo: () => go(history.redo),
    can: history.can,
  };

  // ---------- what a person does ----------
  function change(next) {
    if (next === current) return false;
    current = next;
    if (!byStep) step();
    return true;
  }

  function paint(key, squares, color) {
    const on = it.today.get(key), now = current;
    if (!on || (color !== null && !isSolid(color))) return false;
    const w = on[0].length, places = new Set(squares.filter(([c, r]) => (on[r]?.[c] ?? EMPTY) !== EMPTY).map(([c, r]) => r * w + c));
    if (!places.size) return false;
    const { isFirst, together, mates } = it.about.get(key), isNearPlain = mates.some(one => now.plain.has(one));
    const isOwn = now.grids.has(key) && !(isNearPlain && stateOf(key, now) === 'plain');
    // (While strokes go on on the same drawing, nothing else has to be known. That's what makes them quick. A new color needs
    // all of them where they go: which letters are free mustn't depend on whether somebody asked for the skin in between.)
    const letter = color === null ? EMPTY : Object.keys(now.inks).find(ch => sameColor(now.inks[ch], color));
    const state = isOwn && letter && !worked.has(now) && (now.waiting?.key ?? key) === key ? now : settled(now);
    const before = isOwn ? state.grids.get(key) : seenOn(key, now), got = letter ? { letter, inks: state.inks } : newLetter(state, color);
    if (!got) return false;
    const put = rows => mapRows(rows, (ch, c, r) => (places.has(r * w + c) ? got.letter : ch)), ink = put(before), isChanged = !same(ink, before);
    // (Where it shows plain colors any stroke says something: that these are the right ones there.)
    if (!isChanged && (isOwn || stateOf(key, now) === 'follows')) return false;
    let next = { ...state, inks: got.inks, grids: new Map(state.grids).set(key, ink), plain: without(state.plain, [key]) };
    if (!isFirst) next.own = new Map(state.own).set(key, put((isOwn && state.own.get(key)) || blankOf(on)));
    if (isNearPlain && !(isOwn && isPainted(before))) for (const keys of [together, mates]) if (!isWorn(key, next)) next = withPlainAsPaint(keys, next, now);
    next = withItsSteps(key, next, now);
    if (isChanged && goesInto(key, next).length) next.waiting = { key, grids: [...(state.waiting?.grids ?? [before]), ink] };
    return change(next.waiting?.grids.length > WAITING ? { ...next, ...wentOn(next), waiting: null } : next);
  }
  // A stroke that nobody would see, because others of its group have to show plain colors: those have them as their paint.
  function withPlainAsPaint(keys, next, now) {
    const plain = keys.filter(one => next.plain.has(one)), own = new Map(next.own);
    for (const one of plain) own.delete(one);
    return { ...next, own, plain: without(next.plain, plain), grids: new Map([...next.grids, ...plain.map(one => [one, seenOn(one, now)])]) };
  }
  // A stroke on a step of an idle animation is for all of its steps: those that follow have what is seen there for their
  // own paint from now on, or it would be there in some of them only. (Never the main drawing.)
  function withItsSteps(key, next, now) {
    const { isMain, steps } = it.about.get(key), others = isMain ? [] : [...(steps?.keys ?? [])].filter(one => !it.about.get(one).isMain && !next.grids.has(one) && !next.plain.has(one));
    const seen = others.map(one => [one, shownOn(one, now).ink]).filter(([, ink]) => ink);
    return seen.length ? { ...next, grids: new Map([...next.grids, ...seen]) } : next;
  }

  function choose(letters, color) {
    const state = settled(current), mine = [letters].flat().filter(one => Object.hasOwn(it.ours, one) && !/^#.{6}00$/.test(it.ours[one]));   // (what can't be seen stays so)
    if (!mine.length || (color !== null && !isSolid(color))) return false;
    const colors = { ...state.colors, ...(color !== null && shadesOf(mine, color.toLowerCase(), it)) };
    if (color === null) for (const one of mine) delete colors[one];
    return same(colors, state.colors) ? false : change({ ...state, colors });
  }

  function setPlain(key, on) {
    const now = current, state = settled(now), isAll = keys => keys.every(one => state.plain.has(one));
    if (!it.today.has(key)) return false;
    const { together, mates } = it.about.get(key);
    if (on) return isAll(together) ? false : change({ ...state, plain: new Set([...state.plain, ...together]) });
    if (stateOf(key, now) !== 'plain') return false;
    const next = { ...state, plain: without(state.plain, together) };
    // (Where others of its group keep it plain, those aren't plain any more either.)
    return change(stateOf(key, next) === 'plain' ? { ...next, plain: without(next.plain, mates) } : next);
  }

  function colorToo(key) {
    const now = current, isUnsure = (one, state) => stateOf(one, state) === 'unsure';
    if (!it.today.has(key) || !isUnsure(key, now)) return false;
    const { group, together } = it.about.get(key), keys = [...new Set([...together, ...group])];
    let state = settled(now);
    // (The main drawing first. With its paint the others mostly follow.)
    for (const isTurn of [one => it.about.get(one).isMain, () => true]) {
      const unsure = keys.filter(one => isTurn(one) && isUnsure(one, state));
      if (unsure.length) state = { ...state, grids: new Map([...state.grids, ...broughtTo(unsure, state)]) };
    }
    return change(state);
  }
  // What was found for them before anything was judged: [[key, grid], ...]. Where nothing was, or where a piece of the paint
  // was left out because most of it has no place, stays what is seen there.
  function broughtTo(keys, state) {
    const found = new Map();
    return keys.map(key => {
      const { figure, as } = it.about.get(key);
      if (!found.has(figure)) found.set(figure, foundIn(handedOver(figure, state), figure.design));
      const { ink, best } = found.get(figure).get(as), look = plainLook(key, state), paint = best?.ink.join('');
      if (!ink || !best) return [key, ink ?? look];
      return [key, mapRows(ink, (ch, c, r) => {
        const at = r * ink[0].length + c, place = best.match ? best.match[at] : at;
        return ch !== EMPTY || (place >= 0 && paint[place] === EMPTY) ? ch : look[r][c];
      })];
    });
  }

  function rename(text) {
    const now = current, called = cleanName(text);
    return called && called !== now.name ? change({ ...now, name: called }) : false;
  }

  // ---------- strokes that go on into other painted drawings ----------
  // How paint gets from one drawing to another, looked for once: { match, isStep, loose, last, places, shared }.
  //   match     which place of the one each square of the other is (carry.js)
  //   isStep    a step of its idle animation that is mostly the same: carryAll finds a place for every square
  //   loose     the squares of the other that weren't found
  //   last      what was last found for it: see goOn
  //   places, shared   see placesIn, placesOfStep
  // (fitSkin has the same rules for what follows.)
  function wayTo(one, other) {
    const both = `${one} ${other}`;
    if (!ways.has(both)) ways.set(both, findWay(one, other));
    return ways.get(both);
  }
  function findWay(one, other) {
    const from = it.today.get(one), to = it.today.get(other), { steps, main, isMain } = it.about.get(other), isBeside = !!steps?.keys.has(one), signs = to.join('');
    const isByPlace = isBeside && steps.byPlace && (steps.turns || sameOutline(from, to)), isSame = same(from, to) || (isByPlace && sameOutline(from, to));
    // (The squares of a block are all alike: which of its front is which from the side, only block.js can say.)
    const match = isBlock && one === 'front' && other === 'side' ? sidePlaces(from) : isSame || isByPlace ? matchInPlace(from, to) : matchOf(from, to);
    const loose = [...signs].flatMap((ch, at) => (ch !== EMPTY && match[at] < 0 ? [at] : []));
    // (A step is one also for a main drawing that its idle animation never shows: Medusa's.)
    return { match, loose, isStep: !!steps && !isMain && (isBeside || one === main) && !isSame && (isByPlace || areAlike(from, to, match)) };
  }
  // Where each square of one drawing can be seen in another: square -> its places there, the likeliest first.
  function placesIn(one, other) {
    const way = wayTo(one, other);
    if (!way.places) {
      const [from, to] = [it.today.get(one), it.today.get(other)];
      way.places = new Map([...strays(from, to, way.match), ...nearest(from, to, way.match)]);
      way.match.forEach((place, at) => { if (place >= 0) way.places.set(place, [...(way.places.get(place) ?? []), at]); });
    }
    return way.places;
  }
  // The same for two steps of an idle animation, also by the square of the main drawing that both have it from.
  function placesOfStep(one, other) {
    const way = wayTo(one, other);
    if (!way.shared) {
      const { main } = it.about.get(one), places = way.shared = new Map(placesIn(one, other)), there = main && placesIn(main, other);
      if (main) for (const [from, mine] of placesIn(main, one)) for (const at of mine) places.set(at, [...(places.get(at) ?? []), ...(there.get(from) ?? [])]);
    }
    return way.shared;
  }
  // The painted drawings of a state, the main ones first, in the same order whatever was painted first.
  function paintedIn({ grids, plain }) {
    return [...it.today.keys()].filter(key => grids.has(key) && !plain.has(key)).sort((a, b) => it.about.get(b).isMain - it.about.get(a).isMain);
  }
  // The other painted drawings a stroke on this one goes on into. (Two arms that are the same drawing: see familyOf.)
  function goesInto(key, state) {
    const { figure, isFirst, isMain, view, kin, twins } = it.about.get(key);
    const mine = paintedIn(state).filter(one => one !== key && it.about.get(one).figure === figure && !it.about.get(one).isFirst);
    const to = isFirst ? () => true : isMain ? one => it.about.get(one).view === view : one => !it.about.get(one).isMain && kin.includes(one);
    return [...twins.filter(one => state.grids.has(one) && !state.plain.has(one)), ...mine.filter(to)];
  }

  // The grids with the last strokes in all drawings they go on into, and what is by hand there: { grids, own }.
  function wentOn(state) {
    const { waiting } = state, grids = new Map(state.grids), own = new Map(state.own);
    if (!waiting) return { grids, own };
    const isOf = colorsBy(state.inks), alike = (a, b) => a === b || isOf(a) === isOf(b), letters = plainThrough(waiting, state);
    // (Each drawing with the grids the strokes made of it. What a side shows goes on into its looks from there, so that they
    // stay like it. One after the other: the second stroke over a square finds there what the first one left.)
    const through = new Map(), into = (one, other) => {
      const steps = goOn(one, other, through.get(one), { grids, own, alike, letters });
      through.set(other, steps);
      grids.set(other, steps.at(-1));
    };
    through.set(waiting.key, waiting.grids);
    for (const source of [waiting.key, ...it.about.get(waiting.key).twins]) {
      if (source !== waiting.key && grids.has(source) && !state.plain.has(source)) into(waiting.key, source);
      if (!through.has(source)) continue;
      for (const other of goesInto(source, state)) if (!it.about.get(other).isFirst) {
        const { main } = it.about.get(other);
        into(it.about.get(source).isFirst && main !== other && through.has(main) ? main : source, other);
      }
    }
    return { grids, own };
  }
  // What the strokes that made those grids of one drawing make of another one: its grids before them and after each.
  function goOn(one, other, steps, { grids, own, alike, letters }) {
    const from = it.today.get(one), on = it.today.get(other), signs = on.join(''), way = wayTo(one, other), { match, loose, isStep } = way, out = [grids.get(other)];
    const ink = [...out[0].join('')], hand = [...(own.get(other) ?? blankOf(on)).join('')], isByHand = !!it.about.get(one).steps?.keys.has(other) && !it.about.get(one).isMain;
    // (Erased, a square is as it was before: as somebody painted it there.)
    const put = (at, letter) => { if (isByHand) hand[at] = letter; ink[at] = letter === EMPTY ? hand[at] : letter; };
    // (What fitSkin would find for those grids. The last one is asked for again with the next stroke.)
    const given = rows => (isStep || loose.length ? (way.last?.rows === rows ? way.last : (way.last = { rows, got: (isStep ? carryAll : carry)(from, rows, on, match).ink.join('') })).got : '');
    for (let i = 1, got = given(steps[0]); i < steps.length; i++) {
      const was = steps[i - 1].join(''), is = steps[i].join(''), before = got;
      got = given(steps[i]);
      if (isStep) {
        ink.forEach((ch, at) => { if (before[at] !== got[at] && alike(ch, before[at])) put(at, got[at]); });
        // (Two squares can be one in a narrower step. What becomes of that one is for both, or the other goes on and off.)
        if (isByHand) ink.forEach((ch, at) => {
          const place = ch === EMPTY || before[at] !== EMPTY || got[at] !== EMPTY ? undefined : placesOfStep(other, one).get(at)?.find(place => alike(was[place], ch));
          if (place !== undefined && was[place] !== is[place]) put(at, is[place]);
        });
      }
      else {
        match.forEach((place, at) => { if (place >= 0 && was[place] !== is[place] && alike(ink[at], was[place])) put(at, is[place]); });
        // (What wasn't found has the paint of the part it's in, or of its letter where it was unsure.)
        for (const at of loose) if (hand[at] === EMPTY) {
          const [old, now] = [letters[i - 1], letters[i]].map(plain => plain?.get(signs[at]) ?? EMPTY);
          if (before[at] !== got[at] && alike(ink[at], before[at])) put(at, got[at]);
          else if (ink[at] !== EMPTY && old !== now && alike(ink[at], old)) put(at, now);
        }
      }
      out.push(inRows(ink, on));
    }
    if (isByHand) own.set(other, inRows(hand, on));
    return out;
  }
  function settled(state) {
    if (!state.waiting) return state;
    const { grids, own } = worked.get(state) ?? wentOn(state);
    return { ...state, grids, own, waiting: null };
  }

  // ---------- plain colors ----------
  // The paint each letter has where a drawing has none of its own, as fitSkin has it: letter -> letter of inks. front, side:
  // their grids, if they have one.
  function plainIn(front, side, inks) {
    const kept = Object.entries({ front, side }).filter(([view]) => it.today.has(view)).map(([view, ink]) => [view, { on: it.today.get(view), ink }]);
    const itself = Object.fromEntries(Object.keys(inks).map(letter => [letter, letter]));
    return new Map(Object.entries(plainOf({ inks: itself }, new Map(kept), new Set(Object.keys(it.ours)))));
  }
  // The same before some strokes and after each. (Only the front and the side say it.)
  function plainThrough({ key, grids }, state) {
    const gridOf = view => (state.plain.has(view) ? undefined : state.grids.get(view));
    return grids.map(rows => (['front', 'side'].includes(key) ? plainIn(key === 'front' ? rows : gridOf('front'), key === 'side' ? rows : gridOf('side'), state.inks) : null));
  }
  // Plain colors as a grid, for any drawing. A letter that has its color from the paint in front gets that paint, for beside
  // a grid its own color would show. shown: see workOut.
  function plainLooks(shown, { colors, inks }) {
    const plain = plainIn(shown.get('front')?.ink, shown.get('side')?.ink, inks);
    return key => mapRows(it.today.get(key), letter => (letter === EMPTY || Object.hasOwn(colors, letter) ? EMPTY : plain.get(letter) ?? EMPTY));
  }
  function plainLook(key, state) {
    const got = workOut(state);
    return (got.looks ??= plainLooks(got.shown, state))(key);
  }
  // What is seen on a drawing, as a grid of its own.
  function seenOn(key, state) {
    return shownOn(key, state).ink ?? plainLook(key, state);
  }
  function shownOn(key, state) {
    return workOut(state).shown.get(key);
  }
  function stateOf(key, state) {
    return shownOn(key, state).state;
  }
  function isWorn(key, state) {
    return !!workOut(state).worn.ink.drawings[key];
  }

  // ---------- what follows, and what comes out ----------
  // A family's painted and plain drawings as a skin for fitSkin. (Without its front it would work one out.)
  function handedOver({ keys, isBody }, state) {
    const drawings = {};
    for (const [as, key] of keys) {
      const on = it.today.get(key);
      if (state.plain.has(key)) drawings[as] = { on, plain: true }; else if (state.grids.has(key)) drawings[as] = { on, ink: state.grids.get(key) };
    }
    return { ...(isBody && about), name: '', colors: {}, inks: {}, drawings };
  }
  // What each drawing that isn't painted gets from those that are: a grid, or null where too little of it finds its place. A
  // plain one keeps those plain that are judged with it.
  function followersOf(state) {
    const given = new Map();
    for (const figure of it.figures) {
      const keys = [...figure.keys.values()], asked = keys.map(key => (state.plain.has(key) ? null : state.grids.get(key)));
      let last = followed.get(figure);
      if (!last || asked.some((ink, i) => ink !== last.asked[i])) {
        // (Nothing painted anywhere, or nothing there to paint: that's no doubt.)
        const got = asked.some(isPainted) ? followersIn(handedOver(figure, state), figure.design) : null;
        last = { asked, given: new Map([...figure.keys].map(([as, key]) => [key, got && isPainted(it.today.get(key)) ? got[as] ?? null : blankOf(it.today.get(key))])) };
        followed.set(figure, last);
      }
      for (const [key, ink] of last.given) given.set(key, ink);
    }
    return given;
  }

  // Everything that follows from a state, once: { grids, own (see wentOn), shown (key -> { ink, state }, the inks as in the
  // state), drawings (the same as it's given out), whole (the skin, also one that can't be kept), worn }, and later looks.
  function workOut(state) {
    if (worked.has(state)) return worked.get(state);
    const went = wentOn(state), now = { ...state, ...went }, given = followersOf(now), shown = new Map(), propped = new Map();
    for (const key of it.today.keys()) {
      const ink = state.plain.has(key) ? null : went.grids.get(key) ?? given.get(key);
      shown.set(key, { ink, state: state.plain.has(key) ? 'plain' : went.grids.has(key) ? 'painted' : ink ? 'follows' : 'unsure' });
    }
    const got = { ...went, shown, ...wornIn(state, shown, propped) };
    // Some that have a grid can be worn plain because others beside them have none. Those that are unsure get their plain
    // colors as their paint, and what is still plain then is so because somebody wants one of the others plain.
    const lost = () => [...it.today.keys()].filter(key => shown.get(key).ink && !got.worn.ink.drawings[key]);
    const isUnsure = key => shown.get(key).state === 'unsure', beside = keys => new Set(keys.flatMap(key => it.about.get(key).mates).filter(isUnsure));
    const bare = beside(lost());
    if (bare.size) {
      got.looks = plainLooks(shown, state);
      for (const key of bare) propped.set(key, got.looks(key));
      Object.assign(got, wornIn(state, shown, propped));
    }
    const hidden = lost().filter(key => isPainted(shown.get(key).ink));
    for (const key of [...hidden, ...beside(hidden)]) shown.set(key, { ink: null, state: 'plain' });
    got.drawings = [...it.today].map(([key, on]) => ({ key, on, ink: shown.get(key).ink && got.lettered(shown.get(key).ink), state: shown.get(key).state, group: it.about.get(key).group }));
    worked.set(state, got);
    if (worked.size > KEPT) worked.delete(worked.keys().next().value);
    return got;
  }
  // The skin with these grids, and what the engine makes of it: { whole, worn, lettered }. (A grid that is worn plain is
  // in it all the same, or it would be gone from the file.)
  function wornIn(state, shown, propped) {
    const grids = new Map([...shown].map(([key, { ink }]) => [key, propped.get(key) ?? ink])), { inks, lettered } = asWritten([...grids.values()], state.inks);
    const palette = Object.fromEntries(Object.entries(it.ours).filter(([key]) => key.length > 1 || it.drawn.has(key) || Object.hasOwn(state.colors, key))), of = namesOf(design.names, key => Object.hasOwn(palette, key));
    const whole = { ...about, name: state.name,
      palette, ...(of && { of }), colors: isBlock ? colorsFor(state.colors) : { ...state.colors }, inks, drawings: Object.fromEntries([...grids].map(([key, ink]) => [key, { on: it.today.get(key), ...(ink ? { ink: lettered(ink) } : { plain: true }) }])) };
    return { whole, worn: fitSkin(whole, design).skin, lettered };
  }
  function resultOf(state) {
    begun ??= workOut(first).whole;
    const { whole } = workOut(state), isUnchanged = same(whole, begun);
    if (skin && isUnchanged && !kept.another) return skin;
    if (kept?.isTheirs && same({ ...whole, name: begun.name }, begun)) return { ...skin, name: whole.name };
    if (!skin && isUnchanged) return { problem: 'unchanged' };
    if (Object.keys(whole.inks).length > PAINT_LETTERS.length) return { problem: 'colors' };
    // (It's said about the skin and is no part of it: no file has it, whoever writes the skin as it is.)
    return kept?.another ? Object.defineProperty({ ...whole }, 'fresh', { value: true }) : whole;
  }

  // ---------- opening one that is kept ----------
  // The state it's in on the companion of today. Which of its drawings followed isn't in the file: those that have just
  // what they would get now do. { state, lost, another, isTheirs (somebody made the companion) }
  function openKept() {
    // (What somebody made keeps all paint that finds its place: there the fit says what is kept of today's drawings.)
    const fit = fitSkin(skin, design), drawings = fit.stayed?.kept ?? Object.fromEntries(withNewNames(new Map(Object.entries(skin.drawings)), it.today)), has = key => Object.hasOwn(drawings, key);
    const hadPaint = Object.keys(skin.drawings).filter(key => isPainted(skin.drawings[key].ink));
    // (A choice for a letter we no longer have means nothing, and no file would take it.)
    const colors = Object.fromEntries(Object.entries(isBlock ? colorsIn(skin) : skin.colors).filter(([key]) => key.length > 1 || Object.hasOwn(it.ours, key)));
    if (!fit.skin) return { state: { ...bare, colors }, lost: hadPaint, another: true };

    // The paint of each of today's drawings. Where nothing changed it's what is kept, whatever fitSkin says: a front that
    // lost its paint takes it from all others there. So those we drew anew are asked for once more beside such a front.
    let given = fit.skin.ink?.drawings ?? {};
    const asked = { ...drawings }, bald = new Set();
    for (const view of VIEWS) if (it.today.has(view) && !given[view] && !(has(view) && drawings[view].plain)) {
      asked[view] = { on: it.today.get(view), ink: blankOf(it.today.get(view)) };
      bald.add(view);
      given = fitSkin({ ...skin, drawings: asked }, design).skin.ink.drawings;
    }
    const isSame = key => has(key) && same(drawings[key].on, it.today.get(key)), inkOf = key => (isSame(key) ? drawings[key].ink : bald.has(key) ? undefined : given[key]);

    const state = { ...bare, colors, inks: { ...skin.inks }, grids: new Map(bare.grids) }, firsts = [...bare.grids.keys()], isPlain = key => has(key) && !!drawings[key].plain;
    // (One that isn't in the file has nothing yet. Else the front would get what fitSkin makes for it out of the side.)
    for (const key of firsts) if (has(key) && inkOf(key)) state.grids.set(key, inkOf(key));
    // First by what the main drawings give. A drawing can also have followed another one than those: it's painted then, and
    // so are those that would get something else, now that there are more to get it from.
    // (One that isn't in the file can have come from another one, too: a new look that is drawn as one we have.)
    const mine = [...it.today.keys()].filter(key => !firsts.includes(key) && (has(key) ? !isPlain(key) && inkOf(key) : isPainted(inkOf(key))));
    const settle = () => {
      for (;;) {
        const followers = followersOf(state), others = mine.filter(key => !state.grids.has(key) && !same(followers.get(key), inkOf(key))), mains = others.filter(key => it.about.get(key).isMain);
        if (!others.length) return followers;
        for (const key of mains.length ? mains.slice(0, 1) : others) state.grids.set(key, inkOf(key));
      }
    };
    let followers = settle();
    // (A limb of which nothing is kept showed plain colors until now.)
    const bareLimbs = firsts.filter(key => key !== 'front' && !has(key)), looks = plainLooks(new Map(VIEWS.map(view => [view, { ink: isPlain(view) ? null : state.grids.get(view) ?? followers.get(view) }])), state);
    for (const key of bareLimbs) state.grids.set(key, looks(key));
    if (bareLimbs.some(key => isPainted(state.grids.get(key)))) followers = settle();
    // One kept plain that would have paint now was wanted so. So was one that keeps the paint of another of its group from being
    // seen: an unsure one would have a grid beside that (workOut), though not beside one that is seen. Of the others nobody knows,
    // and they show the same. For a step of an idle animation it's all of them; one beside a painted step is from before they were
    // steps of the same, and the paint stays.
    const hasPaint = key => has(key) && !!inkOf(key), isBeside = key => it.about.get(key).mates.some(one => one !== key && hasPaint(one) && !given[one]);
    for (const key of it.today.keys()) if (isPlain(key) && (firsts.includes(key) || followers.get(key) || isBeside(key))) {
      const { together } = it.about.get(key);
      if (!together.some(hasPaint)) for (const one of together) state.plain.add(one);
    }
    const isRenamed = key => mine.some(one => !Object.hasOwn(skin.drawings, one) && same(drawings[key], { on: it.today.get(one), ink: inkOf(one) }));
    return { state, lost: fit.stayed?.lost ?? hadPaint.filter(key => (it.today.has(key) ? !inkOf(key) : !isRenamed(key))), another: false, isTheirs: !!fit.stayed };
  }
}

// ---------- the companion ----------

// What a new coloring starts from: { from (named in the result), colors (chosen), moving }.
const ONLY_COLORS = new Set(['label', 'colors', 'eye', 'eyes', 'fx']);
function startAt(design, key) {
  const own = ownSkin(design, key), effect = own?.fx ?? SKINS[key]?.fx;
  if (own && Object.keys(own).some(field => !ONLY_COLORS.has(field))) return { from: key };
  return own || Object.hasOwn(SKINS, key ?? '') ? { colors: stillColors(design, key), moving: !!effect } : {};
}
// One of the companion's own skins, not a shared one and nobody's own.
function ownSkin({ skins }, key) {
  const own = typeof key === 'string' && !Object.hasOwn(SKINS, key) && !key.startsWith('my-') && Object.hasOwn(skins ?? {}, key) ? skins[key] : null;
  return own?.label ? own : null;
}
// A skin of the design without its effect. (One the engine doesn't know does nothing.)
const stillLook = (design, key) => lookFor({ ...design, skins: { ...design.skins, [key]: { ...design.skins?.[key], fx: 'still' } } }, key);
// A color, also one that is said by a letter ("lid": "@s", the color of its skin), as it is in that look.
const solidIn = (look, color) => (color[0] === '@' ? look.color(color, 0, 0, 0) : color).slice(0, 7);
// The colors of a skin that are others than ours.
function stillColors(design, key) {
  const look = stillLook(design, key), out = {};
  for (const [one, ours] of Object.entries(oursIn(design, design.body))) {
    const color = one === 'eye' ? look.eye : EYES.includes(one) ? look.eyes?.[one] : `@${one}`;
    // (What goes by the same letter in both has its color by itself.)
    if (!color || (EYES.includes(one) && color[0] === '@' && color === design.body.eyes[one])) continue;
    if (!sameColor(solidIn(look, color), ours.slice(0, 7))) out[one] = solidIn(look, color).toLowerCase();
  }
  return out;
}

// The companion as it's drawn today, in the skin of ours it starts from:
//   from     that skin's key, if there still is one
//   today    key -> rows, of its body and of what is drawn beside it
//   figures  what is colored each by itself, the body first (see familyOf): { keys: its drawings, by the keys they have there
//            -> their own, design: a companion of only these, isBody }
//   about    key -> what the rules ask about a drawing:
//              figure, as   the figure it's in and its key there; view: "front", "side" or "left"
//              isMain       the main drawing of a view there. isFirst: the one of the front, of which the others are looks
//                           and other sides; it has a grid from the start
//              main         the main one of its view (another one's where that view has none)
//              kin          the keys judged together with it there. steps: its idle animation there, as idleOf has it
//              twins        other arms or legs of the front that are the same drawing
//              group        what drawings() says. together: what plain colors on it are for
//              mates        those without whose paint it can lose its own: group, steps
//   drawn    the letters in them, with how many squares of the main drawings each has
//   ours     the colors it has, by letter and by part
function figureOf(design, from) {
  const own = ownSkin(design, from), body = ((own && lookFor(design, from).design) || design).body, ofBody = drawingsOf(body), limbs = limbsOf(body);
  const today = new Map([...ofBody, ...limbs]), about = new Map(), behind = behindOf(body, limbs);
  const figures = [{ keys: new Map([...ofBody.keys()].map(key => [key, key])), design, isBody: true, body, rows: ofBody }, ...familiesOf(body, limbs)];
  for (const figure of figures) {
    const { keys, rows } = figure, steps = idleOf(stepsOf(figure.body, rows)), groups = groupsOf(figure.design, figure.body, rows), named = list => list.map(as => keys.get(as));
    for (const [as, key] of keys) {
      const view = viewOf(as), kin = named(groups.find(group => group.includes(as)) ?? [as]), idle = steps.get(as), its = idle && { ...idle, keys: new Set(named([...idle.keys])) };
      const isMain = VIEWS.includes(as) || as === OTHER, round = behind.find(list => list.includes(key)), beside = figure.isBody ? [] : behind.find(list => list.length && wordOf(list[0]) === wordOf(key)) ?? [];
      about.set(key, { figure, as, view, isMain, isFirst: isMain && view === 'front', main: keys.get(mainOf(as, rows)), kin, steps: its,
        twins: !['arm', 'leg'].includes(wordOf(key)) && as !== OTHER ? [] : [...limbs].filter(([one, on]) => one !== key && isFrontLimb(one) && same(on, today.get(key))).map(([one]) => one),
        group: figure.isBody ? kin : round ?? [key], together: figure.isBody ? [...(its?.keys ?? [key])] : round ?? [key],
        mates: [...new Set(figure.isBody ? [...kin, ...(its?.keys ?? [])] : [key, ...beside])] });
    }
  }
  const drawn = new Map();
  for (const [key, rows] of today) for (const ch of rows.join('')) if (ch !== EMPTY) drawn.set(ch, (drawn.get(ch) ?? 0) + (about.get(key).isMain ? 1 : 0));
  return { from: own ? from : undefined, body, today, figures, about, drawn, ours: oursIn(design, body, own ? from : undefined) };
}

// What is drawn beside the body (limbDrawings in drawings.js), by families: a limb as the front shows it, the same one from the
// side, and as a look draws it. Within one, paint goes from drawing to drawing as it does on the body, each called by the
// key it would have there. The other arm is a front of its own, for the arm at the side can be either one.
const OTHER = 'front.R';
const PLACES = { arm: ['arm', 'front'], armR: ['arm', OTHER], armSide: ['arm', 'side'], leftArm: ['arm', 'left'], leg: ['leg', 'front'], legSide: ['leg', 'side'], leftLeg: ['leg', 'left'],
  tail: ['tail', 'front'], leftTail: ['tail', 'left'], tailTip: ['tailTip', 'front'], leftTailTip: ['tailTip', 'left'],
  behind: ['behind', 'front'], sideBehind: ['behind', 'side'], leftBehind: ['behind', 'left'], hanging: ['hanging', 'front'], sideHanging: ['hanging', 'side'] };
const wordOf = key => key.split('.')[0];
const isFrontLimb = key => ['arm', 'armR', 'leg'].includes(wordOf(key));
function familyOf(key) {
  const { word, look, number = '0' } = nameOf(key), [family, view] = PLACES[word];
  return { name: `${family}.${number}`, as: look ? `${view}.${look}` : view };
}
function familiesOf(body, limbs) {
  const families = new Map();
  for (const key of limbs.keys()) {
    const { name, as } = familyOf(key);
    if (!families.has(name)) families.set(name, new Map());
    families.get(name).set(as, key);
  }
  return [...families].map(([name, keys]) => {
    const rows = as => (keys.has(as) ? { art: limbs.get(keys.get(as)) } : {}), looks = view => Object.fromEntries([...keys.keys()].filter(as => as.startsWith(`${view}.`)).map(as => [as.slice(view.length + 1), rows(as)]));
    const part = view => ({ ...rows(view), variants: looks(view) }), idle = name.startsWith('behind') && body.cycle && { cycle: { variants: body.cycle.variants, turns: true } };
    const family = { kind: 'art', ...part('front'), side: { ...part('side'), left: part('left') }, ...idle };
    return { keys, design: { body: family }, body: family, rows: drawingsOf(family) };
  });
}

// The dark squares of an open eye, as drawEyes in rig.js draws them.
export const hasIris = (body, skin) => body.eyes?.style === 'block' || !!(skin?.eyes?.iris ?? body.eyes?.iris);

// By letter, and by the names of the parts it has. from: in that skin.
export function oursIn(design, body, from) {
  const own = from && design.skins[from], look = stillLook(design, from ?? 'original'), { style, color, white, iris, lid } = { ...body.eyes, ...own?.eyes }, out = {};
  for (const [key, value] of Object.entries({ ...body.palette, ...own?.colors })) if (isLetter(key, { made: false })) out[key] = value;
  const parts = { ...limbColors(body) };
  if (style && style !== 'none') {
    const separate = hasIris(body, own);
    if (style === 'pupil' || !separate) parts.eye = own?.eye ?? color ?? '#1A1A1A';
    if (style !== 'notch') parts.white = white ?? '#FFFFFF';
    if (separate) parts.iris = iris ?? '#1A1A1A';
    if (lid) parts.lid = lid;
  }
  for (const key of PARTS) if (Object.hasOwn(parts, key)) out[key] = solidIn(look, own?.colors?.[key] ?? parts[key]);
  return out;
}

// ---------- colors ----------

// One color for several shades of a thing: { letter: color }. The one with most squares gets it. The others stay as much
// lighter or darker as they are in ours, and move closer together where white or black leaves no room for that.
function shadesOf(letters, color, { ours, drawn }) {
  const squares = letter => drawn.get(letter) ?? 0, lead = letters.reduce((most, one) => (squares(one) > squares(most) ? one : most));
  const off = new Map(letters.map(one => [one, lightness(ours[one]) - lightness(ours[lead])])), at = lightness(color), shades = ramp(['#000000', color, '#ffffff']);
  const fits = (room, most) => (most > room ? room / most : 1), up = fits(1 - at, Math.max(...off.values())), down = fits(at, -Math.min(...off.values()));
  return Object.fromEntries([...off].map(([one, by]) => [one, by ? shades.at(at + by * (by > 0 ? up : down)).toLowerCase() : color]));
}

// The color of each sign in a grid, '' for none.
function colorsBy(inks) {
  const colors = new Map(Object.entries(inks).map(([letter, color]) => [letter, color.toLowerCase()]));
  return ch => colors.get(ch) ?? '';
}
// The letters to paint with, then signs only used in here: more colors than a file can have may be on it for a while.
const signs = function* () { yield* PAINT_LETTERS; for (let code = 0xE000; code < 0xF900; code++) yield String.fromCharCode(code); };
// The first letter no square has for a color that has none, and the colors with it: { letter, inks }. Null when there is none.
function newLetter({ grids, own, inks }, color) {
  const used = new Set([...grids.values(), ...own.values()].flatMap(rows => [...new Set(rows.join(''))]));
  for (const letter of signs()) if (!used.has(letter)) return { letter, inks: { ...Object.fromEntries(Object.entries(inks).filter(([ch]) => used.has(ch))), [letter]: color.toLowerCase() } };
  return null;
}
// Grids with the colors they use, all of them letters a file can have, as long as there are enough: { inks, lettered: a grid
// with these letters }.
function asWritten(grids, inks) {
  const used = new Set(grids.flatMap(ink => (ink ? [...new Set(ink.join(''))] : []))), free = [...PAINT_LETTERS].filter(ch => !used.has(ch));
  used.delete(EMPTY);
  const other = new Map([...used].filter(ch => !PAINT_LETTERS.includes(ch)).slice(0, free.length).map((ch, i) => [ch, free[i]]));
  return { inks: Object.fromEntries(Object.entries(inks).filter(([ch]) => used.has(ch)).map(([ch, color]) => [other.get(ch) ?? ch, color])),
    lettered: ink => (other.size ? mapRows(ink, ch => other.get(ch) ?? ch) : ink) };
}
