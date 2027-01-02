// The work of the editor in which somebody makes an animation of a companion, without a page: its pictures, when it plays, and
// every action. The hand (hand.js) has the tools, the colors and the rule that one thing is open at a time; play-selection.js has the
// selection; figure-pictures.js knows the letters of a picture, their colors and where its hat sits; engine/beginnings.js makes the pictures
// to begin from and the numbers nobody has to set. Here is what a person does with them, and what comes out: an animation as it's
// kept (cleanPlay in engine/own-file.js), or why there is none yet.
//
//   const work = createPlayWork({ design, play, colors, follows, reserved, later, on, others, as, name, id, floats }, { kept, changed, release, clipboard })
//
// What a host gives. Only `design` has to be there.
//   design     the companion. It stays the same for as long as the work is there
//   play       an animation to go on with. Without one somebody chooses first how to begin (begins, below)
//   colors, follows   as layPlays takes them. For one of ours those of the animation's file, and nothing for a new one. For a
//              companion that somebody made always all colors of its source, and the one `follows` its animations share
//   reserved   only for one that somebody made, and always then: the letters of `colors` that something else uses (its drawing, its
//              other animations). What those say never changes from here. (Letters this animation doesn't use count, too)
//   later      letters that a new color gets only when there is no other: a skin says something about them (freeLetter in ../source.js)
//   on         only with the file of one of ours: its "on". It comes back as it was, until somebody begins again
//   others     { plays, colors, follows }: the companion's other animations, just as layPlays is given them. One for the same
//              moment is left out by itself where only one can play. They never decide whether this one can be kept,
//              only whether it's played beside them
//   as         the moment a new one is for (engine/play-moments.js)
//   name, id   "" until it has one; for a new one (newMadeId in engine/made-name.js)
//   floats     whether it hovers. Without it that is worked out
//   kept(about), changed(what), release(), clipboard      as in work.js
//
// about: one state of it, { name, ... }, the same object as long as nothing is different (name: "" until somebody called it
// something). A stroke only makes that. What becomes of it takes longer and is asked for: result(about).
//
//   now(), trial()       the state now, and what is seen while a color is mixed or the hat is dragged (or null)
//   result(about)        { out, begun, design, problem, at, less, seconds, eyes, mirrored }, worked out once for each. known(about): whether it
//                        has been
//       out              { play, colors, follows, on }, to be kept: what cleanPlay gives back unchanged and layPlays takes whole.
//                        Opened and not changed it's what was given. null with a problem, but not with "size" and "kind": then it's
//                        kept and waits.  (on: only where `reserved` isn't given)
//       draft            when the file can keep the pictures but they are too empty or take too much room to play
//       begun            whether all of its pictures were made in here (begin), and not given
//       design           the companion with this animation and the others laid in, for the preview, or with this one alone when there is
//                        no room for it beside them; its play is the one with the work's `id`. null with a problem
//       problem          null, or why it can't play: "none" (no pictures yet), "empty" (hardly anything to see in the
//                        pictures `at`), "room" (too many pictures or colors, also without the others), "size" or "kind" (the
//                        companion has another drawing or another kind of body than when it was made). "wrong": anything else
//       late             in a fight: the marked picture begins more than 1.5 seconds in (a bug waits)
//       less             what the moment made shorter: "ms", "times"
//       seconds          how long one round takes, when that is more than 20; else null
//       eyes             null: it blinks as ever, or has no eyes there. Else { at, all }: the pictures its eyes aren't found in, and
//                        whether it blinks in none for that (else only not in those)
//       mirrored         true: it has a left side of its own, and going left it shows these pictures mirrored instead
//   can(), size()        { undo, redo }; [columns, rows] of the pictures, null while somebody chooses how to begin
//   state()              { tool, tip, color, question, message, mirror, mirrors, begins, as, isSaid, view, open, before, hat, mark, run }.
//                        mirrors: whether both sides can be done at once here. begins: whether somebody chooses how to begin (the grid
//                        has nothing then). as, view: chosen for that, else the animation's. isSaid: whether somebody said what it's for.
//                        open: the picture on the grid, from 0
//                        run: what elsewhere() is about, the same object while somebody goes on coloring that picture, or null
//       message          { at, key, vars }: at "row" "play.most" { n }, "play.least" { n };
//                        "play.not.kind", "play.not.size", "play.not.view" (a moment it can't be for); "play.done" { n } (that
//                        was repeat(), in so many more); at "top" "nothingThere", "tooManyPasted", "most" { n } and "play.flyRoom"; at "colors" "tooMany" (see Colors); at "locked"
//   colors()             hand.js: `own` are those in its pictures. colorAt(square): the color there, or null
//
// How it begins. Nobody is asked first what it's for: a movement gets the moment it suits, "idle" (now and then) where it can be that, else the
// first it can be in the editor's order, but a bug before a duel. Somebody can have said it, though (`as` from the host, moment(), or an animation
// that was opened): then there is only what can be for that, and nothing where there is no beginning for it. As long as nobody has, beginning
// again offers everything once more.
//   moments()            [{ as, why }], those this body has, in their order. why: null, or what keeps these pictures from it: "size"
//                        (flying they have to be as large as the companion's drawing) or "view" (it never flies seen from there).
//                        While somebody chooses "size" means that there is no beginning for that moment (it can't fly in a
//                        picture when its arms or wings reach out of its drawing), and "kind" that there is none at all
//   views()              the views it can be seen from in the moment that is chosen: "front", "side", always in that order, so they
//                        keep their places. The usual one is chosen at first (state().view). While somebody chooses only those there
//                        is a beginning from
//   ways()               [{ id, play, colors, more }], the beginnings there are for the moment and view that are chosen, the last one "still"
//                        (just as it stands). play has the pictures and the moment it gets, just as begin() makes it. more: whether it comes
//                        after the first few. []: none can be made of this companion (there is no drawing of it)
//   templates()          { ways, views, view }: those of ways() that are more than “still”. views: where there are some, in the order of
//                        views(). view: the chosen one, or if it has none, the first that has (null: there are none at all)
//   free()               [{ view, play, colors }], "still" from each view there is a beginning from, the usual one first
//   begin(id, view)      from the view that is chosen, unless it says another; its pictures are made, and the first is on the grid. Pictures that were there are gone, till Undo.
//                        They have room around it, to move all of it: empty rows on top and a few columns at both sides (not for
//                        flying: those have a size)
//   anew(view), stay()   somebody wants to begin again (view: from there), or not after all. Nothing goes before begin()
//   look(view)           another view, while somebody chooses
//   moment(as)           while somebody chooses: what is offered. Else the pictures are for that moment from now on. Changed
//                        back everything is as it was before, unless somebody changed it meanwhile: a picture that had to be
//                        there twice for a walk, times that were too long for a bug, empty edges that had to go for flying
//
// Its pictures:
//   row(about)           { pictures: [{ key, art, ms, pace }], colors, open, back }. colors: letter -> the color it shows in, for all of
//                        them. ms: as long as it shows in this moment. pace: "quick", "normal" or "slow". key: stays with a picture
//   show(i), turn(by)    another one on the grid: that one, or the next or the previous
//   add(i)               a copy of one after it (without i: of the one on the grid), and that is on the grid then
//   shift(i, to), remove(i)     the one before the open one is open after it's gone, or the new first one. Without i: that one
//   hit(i)               mark the picture that hits, from 0. Without i: the open picture
//   time(ms, i)          how long one shows, 80 to 5000. Without i: all of them. PACES has the usual ones
//   thereAndBack(on)     1 2 3 2, and that is one round
//   often(n)             how many rounds, for now and then
//   clock(about)         { round, times, most }: ms of one round, how many (null but for now and then), and how many there can be
//   pictureRoom()        how many more pictures there is room for that differ from all others: beside the other animations, or without
//                        them once it doesn't fit beside them any more. One that is there twice counts once, so copies can become too
//                        many when they're changed. (It can take a moment the first time)
//   room(), more(), less()        the editor's paper, which is not kept. The old buttons pass "top" or "sides" to more() and fits().
//
// The grid:
//   picture()            { key, w, h, art, colors, before, held }. before: the rows of the picture before it, for its outline, or null
//   before(on)           whether that is to be seen (it is at the start). The first one shows the last where it goes round:
//                        on a walk, flying, asleep and dancing
//   elsewhere(ms)        what was colored, filled or emptied in this picture last, one stroke after the other, could be done in the
//                        other pictures as well: { n, all }, in how many more, and whether all of them have it then. null: there is
//                        nothing of that kind, or no other picture has that place with the same letters. (same-squares.js finds the
//                        place.) Looking takes some ms for each picture, only the first time: after `ms` it's undefined, to go on
//   repeat()             that is done, as one step. A picture in which less than half of it has a place stays as it is
//   down(place, grip, copies), move(places), up() ...    as in work.js, also for the selection: nudge, confirm, reach, selected, copy(cuts),
//                        canPaste, paste, empty, flip(way), unselect
//   hat(on), marks(), hold(id), away(id)      whether somebody tries a hat, and the line it sits on in this picture, as in marks.js
//                        ("head"): it can be dragged. What was set by hand stays; away() has it worked out again
//
// All else is hand.js's. Undo has one step for each thing somebody does, over all pictures, and shows the picture it was done to.
//
// Colors. A picture has letters, and which one a square gets when it's colored is figure-pictures.js's to say, as is what becomes of them when
// all 32 of a file are in use, or all 64 with those of a source. "tooMany" is said when there is none left. What is moved, turned over, or
// copied here keeps its own, and one that was picked up is that very letter until another color is chosen or mixed. What nothing has any
// more is left out in the end (out.colors).
import { airborne, ownTravel } from '../../engine/catalog.js';
import { mainOf } from '../../engine/at-rest.js';
import { asBlock, asDrawing } from '../../engine/block.js';
import { COLOR_LETTERS, LIMITS, kindOf } from '../../engine/design-check.js';
import { layPlays } from '../../engine/lay-plays.js';
import { cleanName, isMadeId, newMadeId } from '../../engine/made-name.js';
import { LARGEST, same } from '../../engine/made-source.js';
import { cleanAnimation, cleanPlay } from '../../engine/own-file.js';
import { isSwitched } from '../../engine/play-moments.js';
import { roundMs as roundOfSteps } from '../../engine/play-pictures.js';
import { crouches } from '../../engine/crouches.js';
import { begin as beginWith, beginnings, hasMoment, numbered, retimed } from '../../engine/beginnings.js';
import { createHistory } from '../source.js';
import { seenOn } from '../ways-seen.js';
import { STARTER } from './colors.js';
import { clipHead, createFigurePictures, framed, headAt, headBox, headMoved, inFrame, offset, once, onPaper, only, remembered, sizeOfArt, solid, swapped, unset, withHead, withPicture } from './figure-pictures.js';
import { createHand } from './hand.js';
import { FOR_PLAY } from './moment-order.js';
import { createSelection } from './play-selection.js';
import { clearEdges, roomStep, rowsIn, sizeWith } from '../edges.js';
import { placesIn } from './same-squares.js';
import { mirrorColumn } from './tools.js';

export const PACES = { quick: 100, normal: 200, slow: 400 };   // ms a picture shows
const paceOf = ms => (ms < 150 ? 'quick' : ms < 300 ? 'normal' : 'slow');
const PAIRED = ['walk', 'fly'];   // (paired: they want two pictures)
const SUITS = [...FOR_PLAY.filter(as => as !== 'fight'), 'fight'];   // the moments a movement gets by itself, the first it can be. (A bug comes to everybody, a duel needs another companion.)
const UNNAMED = 'My animation', LONG = 20;                     // s a round takes until it's said
const WAITS = ['kind', 'size'];                               // why one that can be kept can't play: the companion is another than when it was made
export const LEAST_MS = 80, MOST_MS = 5000;
const FREE = { top: 5, sides: [3, 2, 1, 0] };                  // the room around what it begins with: rows, and columns at each side, as many of them as there can be

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- the frame of its pictures ----------
// A size with room around, as far as a picture can be so large.
const withFree = ([w, h]) => [w + 2 * FREE.sides.find(n => w + 2 * n <= LARGEST), Math.min(h + FREE.top, LARGEST)];
const onPapers = (pictures, size) => pictures.map(one => onPaper(one, size));
// All pictures in another frame, or null.
const inFrames = (pictures, size, down) => { const all = pictures.map(one => inFrame(one, size, down)); return all.every(Boolean) ? all : null; };
// The rows and columns something is colored in, over all pictures: { top, bottom, wide }. wide: how wide a frame has to be at least,
// in odd or even like they are.
function edgesOf(pictures) {
  const rows = pictures.flatMap(({ art }) => art.flatMap((row, r) => (/[^.]/.test(row) ? [r] : []))), w = pictures[0].art[0].length, middle = Math.floor(w / 2);
  const cols = pictures.flatMap(({ art }) => art.flatMap(row => { const first = row.search(/[^.]/); return first < 0 ? [] : [first - middle, row.search(/\.*$/) - 1 - middle]; }));
  let wide = 2 - w % 2;
  while (cols.some(c => c < -Math.floor(wide / 2) || c > wide - 1 - Math.floor(wide / 2))) wide += 2;
  return rows.length ? { top: Math.min(...rows), bottom: Math.max(...rows), wide } : { top: 0, bottom: pictures[0].art.length - 1, wide };
}

export function createPlayWork({ design: ours, play = null, colors, follows = {}, reserved, later = [], on, others = null, as: wanted = null, name = '', id = newMadeId(), floats },
  { kept = () => {}, changed = () => {}, release = () => {}, clipboard = { piece: null } } = {}) {
  // (Of a block, Clawd's body, it's the drawing that pictures are made of: engine/block.js.)
  const design = asDrawing(ours), inFile = !reserved, mine = play?.id ?? id, { body } = design;
  const hovers = floats ?? (inFile ? airborne(design) : kindOf(body) === 'floats'), has = as => hasMoment(as, design, hovers);

  // ---------- the companion as it stands ----------
  const VIEWS = ['front', 'side'].filter(view => mainOf(design, view));
  function viewsFor(as) {
    if (as === 'walk') return [...VIEWS].reverse();
    if (as !== 'fly') return VIEWS;
    const ways = ownTravel(design);
    return ways.length ? [...new Set(ways.flatMap(way => seenOn(way, VIEWS.includes('side'))))] : VIEWS;
  }
  // The beginnings there are from a view, whatever for, and those for a moment (null: nobody has said one) with the moment each gets.
  const offers = {}, offered = view => (offers[view] ??= standing(view) ? beginnings(standing(view), { design, view, floats: hovers }).filter(({ id }) => id !== 'crouch' || crouches(design)) : []);
  const getsIn = (way, view, as) => (as ? [as] : SUITS).find(one => way.as.includes(one) && viewsFor(one).includes(view));
  const startsFrom = (as, view) => offered(view).flatMap(way => { const gets = getsIn(way, view, as); return gets ? [{ ...way, gets }] : []; }), startsOf = as => (as ? viewsFor(as) : VIEWS).filter(view => startsFrom(as, view).length);

  // ---------- the states ----------
  // about: a sheet of pictures (figure-pictures.js, which says what one has) with a moment and numbers: { name, as, view, back, pictures,
  // colors, follows, on, set, size, rise, frame, was, isSaid }
  //   pictures  [{ key, ms, spare, ...a picture's own }]. ms: as somebody has it, also where the moment makes it shorter.
  //             spare: it's there only because the moment wants two
  //   set       { times, stride, hit }, those that aren't to be worked out
  //   size      flying: how large the pictures were before.  rise: how many rows they were lifted when it stopped flying
  //   frame     the minimum playback frame for a non-flying moment, from the saved pictures or the template
  //   isSaid    whether somebody said what it's for, or it got that by itself
  let keys = 0;
  const picture = (art, ms, more) => ({ key: keys++, art, ms, ...more });
  const givenColors = colors ?? {}, usedAtFirst = new Set(play?.pictures.flatMap(({ art }) => [...art.join('')]) ?? []);
  // What its pictures are made of. (shared: the letters that aren't this animation's alone.)
  const figures = createFigurePictures(design, { follows, later, shared: [...(reserved ?? []), ...Object.keys(givenColors).filter(ch => !usedAtFirst.has(ch))],
    source: inFile ? null : { colors: givenColors, plays: others?.plays ?? [] }, played: (about, art) => ({ rows: rowsPlayed(about, art), by: offset(playbackSize(about), sizeOfArt(art)) }) });
  const { standing, shades, headFor, isSet, settled, repainted } = figures;
  const opening = opened(), history = createHistory(opening), now = () => history.now(), places = new WeakMap();   // places: a step -> { before, after }: the picture it was made on, and the one that was shown then
  figures.keeps(opening);
  // An untouched replacement and blank changes to the paper leave the draft where it was.
  const behindTemplate = new WeakMap();
  const toKeep = about => behindTemplate.get(about) ?? (about.pictures.length ? about : opening);
  let open = 0, anew = false;                                  // the picture on the grid; whether somebody chooses once more how to begin
  let asked = { as: !play && wanted && has(wanted) && startsOf(null).length ? wanted : null, view: null };   // what is chosen for beginning (as null: nobody has said it, view null: the usual one)
  const askedAs = about => ({ as: about.isSaid ? about.as : null, view: about.view });

  function opened() {
    const empty = { name: cleanName(play?.name ?? name), as: 'idle', view: 'front', back: false, pictures: [], colors: givenColors, follows, on: null, set: {}, size: null, rise: 0, frame: null, was: {}, isSaid: false };
    if (!play) return empty;
    const { as, view, back = false, times, stride, hit, pictures } = play, numbers = only({ times, stride, hit }, name => ({ times, stride, hit })[name] !== undefined);
    const proposed = retimed({ as, view, ...(back && { back }), pictures }, { design, floats: hovers }).play;
    const drawn = pictures.map(({ art, ms, head }) => picture(art, ms, { head })), frame = as === 'fly' ? null : sizeOfArt(pictures[0].art);
    return { ...empty, as, view, back, frame, isSaid: true, pictures: frame ? onPapers(drawn, withFree(frame)) : drawn, on: on ?? null, was: null, set: only(numbers, name => name === 'hit' || proposed?.[name] !== numbers[name]) };
  }
  const isBegun = () => now().pictures.length > 0, begins = () => anew || !isBegun(), shownPicture = () => now().pictures[open];
  const chosenView = () => { const from = startsOf(asked.as); return from.includes(asked.view) ? asked.view : from[0] ?? 'front'; };

  function keep(next, to = open) {
    if (next === now()) return;
    places.set(next, { before: open, after: to });
    figures.keeps(next);
    open = to; anew = false;
    history.push(next);
    kept(next);
  }
  function go(back) {
    if (back && anew) { anew = false; return; }
    if ((back && select.unpasted()) || !history.can()[back ? 'undo' : 'redo']) return;
    const left = now();
    history[back ? 'undo' : 'redo']();
    const { before, after } = places.get(back ? left : now());
    select.drop(); mark = null; anew = false; open = back ? before : after;
    // (What was chosen for beginning is what it was begun with. A name that was typed before that is no beginning.)
    if (!isBegun() && left.pictures.length) asked = askedAs(left);
    kept(now());
  }

  // ---------- its pictures and its moment ----------
  // A picture's rows as they play. The same rows as long as neither the picture nor what they play in is another: what is
  // remembered goes by the rows (where its hat sits, alones), so a stroke in one of 24 pictures doesn't have all of them looked at
  // again.
  const cuts = new WeakMap();                                  // rows on the paper -> { of, rows }
  function rowsPlayed(about, art) {
    const frame = playbackSize(about), of = `${frame} ${about.as === 'fly'}`;
    if (cuts.get(art)?.of !== of) cuts.set(art, { of, rows: rowsIn(art, frame, offset(sizeOfArt(art), frame)) });
    return cuts.get(art).rows;
  }
  const withPictures = (about, pictures, more) => ({ ...about, ...more, pictures });
  // A picture was put in, taken out or moved. (What hits stays the same picture.)
  function arranged(about, list) {
    const { hit } = about.set, at = hit === undefined ? -1 : list.indexOf(about.pictures[hit]);
    return withPictures(about, list.map(({ spare, ...one }) => one), hit === undefined ? {} : { set: { ...about.set, hit: at < 0 ? Math.min(hit, list.length - 1) : at } });
  }
  const sizeOf = ({ pictures: [{ art }] }) => sizeOfArt(art);
  // As it plays in its moment: retimed() in engine/beginnings.js.
  const plain = ({ as, view, back, set, pictures }) => ({ as, view, ...(back && { back }), ...set, pictures });
  const timed = once(about => retimed(plain(about), { design, floats: hovers, set: Object.keys(about.set) }));
  // (With the same limits for one that waits: what is seen is what is kept.)
  const numbersOf = once(about => (timed(about).play ? timed(about) : numbered(plain(about), { set: Object.keys(about.set) })));
  // The state with its pictures for another moment: { next } or { why }.
  function inMoment(about, as) {
    if (as === about.as) return { next: about };
    if (!has(as)) return { why: 'kind' };
    let { pictures, size, rise, frame } = about;
    const under = standing(about.view)?.under ?? 0, [one, other] = pictures;
    if (!PAIRED.includes(as) && pictures.length === 2 && other.spare && same(one.art, other.art) && one.ms === other.ms && same(headFor(about, one) ?? null, headFor(about, other) ?? null)) pictures = [one];
    if (as === 'fly') {
      if (!viewsFor('fly').includes(about.view)) return { why: 'view' };
      // (As large as the main drawing, and there where that is: its last row is `under` rows over the lowest square.)
      const main = mainOf(design, about.view);
      size = sizeOf(about); pictures = inFrames(pictures.map(one => settled(about, one)), [main[0].length, main.length], under + rise);
      if (!pictures) return { why: 'size' };
    } else if (about.as === 'fly') {
      const [w, h] = sizeOf(about), { top, bottom, wide } = edgesOf(pictures);
      rise = Math.max(0, bottom + 1 - h - under);              // (nothing is under the ground)
      const high = h + under + rise, next = [Math.max(size?.[0] ?? w, wide), Math.max(size?.[1] ?? Math.min(high, LARGEST), high - top)];
      if (next[1] > LARGEST) return { why: 'size' };
      pictures = inFrames(pictures.map(one => settled(about, one)), next, -under - rise);
      frame ??= next;
      size = null;
    }
    if (PAIRED.includes(as) && pictures.length === 1) pictures = [pictures[0], { ...pictures[0], key: keys++, spare: true }];
    const next = { ...about, as, pictures, size, rise, frame }, { why } = timed(next);
    return why ? { why } : { next };
  }

  // ---------- what comes out ----------
  const playbackSize = once(about => {
    const size = sizeOf(about), [w, h] = size;
    if (about.as === 'fly') return size;
    const hats = about.pictures.flatMap(({ set, head }) => set !== false && head ? [headBox(head)] : []);
    const [left, top, right] = clearEdges(about.pictures.map(one => one.art), hats);
    const [wide, high] = about.frame;
    return [Math.max(wide, w - 2 * Math.min(left, right)), Math.max(high, h - top)];
  });
  const playback = once(about => {
    const frame = playbackSize(about), by = offset(sizeOf(about), frame);
    return about.pictures.map(one => {
      const art = rowsPlayed(about, one.art), at = headFor(about, one);
      return { art, ...(at && { head: clipHead(headAt(at, by), frame) }) };
    });
  });
  // How it's laid in: { next }, the design with it, or { why }. By itself, which says whether it can be kept, and with the others, which says
  // whether it's played beside them. Letters of its own that say something else there get other ones for that.
  const laid = ({ design: next, left }) => { const no = left.find(one => one.id === mine); return no ? { why: no.why } : { next }; };
  const byItself = (played, colors, follows) => laid(layPlays(design, [played], { colors, follows }));
  function withOthers(played, colors, follows) {
    const beside = (others?.plays ?? []).filter(one => one.id !== mine && (isSwitched(played.as) || one.as !== played.as)), all = { ...others?.colors }, to = { ...others?.follows }, swap = {};
    const letters = new Set(played.pictures.flatMap(({ art }) => [...new Set(art.join(''))]).filter(ch => ch !== '.')), alike = (one, ch) => solid(all[one]) === solid(colors[ch]) && to[one] === follows[ch];
    for (const ch of letters) {
      const letter = !Object.hasOwn(all, ch) && !Object.hasOwn(to, ch) ? ch : alike(ch, ch) ? ch : Object.keys(all).find(one => alike(one, ch)) ?? [...COLOR_LETTERS].find(one => !Object.hasOwn(all, one) && !Object.hasOwn(to, one) && !letters.has(one));
      if (!letter) return { why: 'room' };
      all[letter] = colors[ch];
      if (follows[ch] !== undefined) to[letter] = follows[ch];
      if (letter !== ch) swap[ch] = letter;
    }
    const its = Object.keys(swap).length ? { ...played, pictures: played.pictures.map(one => ({ ...one, art: swapped(one.art, swap) })) } : played;
    return laid(layPlays(design, [...beside, its], { colors: all, follows: to }));
  }
  const looksOf = (next, view) => { const { steps } = next.plays.find(one => one.id === mine), { variants } = view === 'side' ? next.body.side : next.body; return steps.map(([look]) => variants[look]); };
  // What becomes of one picture by itself: { why } or { look }. Kept for its rows, which are others whenever one of its letters says
  // something else: a stroke changes one of up to 24, and only that one is looked at again.
  const alones = new WeakMap();
  function alone(about, i) {
    const { as, view, colors, follows } = about, { art } = playback(about)[i];
    if (!alones.has(art)) {
      const one = { art, ms: LEAST_MS }, { next, why } = byItself({ id: mine, name: UNNAMED, view, ...(as === 'fly' ? { as, pictures: [one, one] } : { as: 'idle', times: 1, pictures: [one] }) }, colors, follows);
      alones.set(art, why ? { why } : { look: looksOf(next, view)[0] });
    }
    return alones.get(art);
  }
  // Which pictures its eyes aren't found in: null when it blinks in all of them, or never does. (The engine's own are there in all of
  // them or in none. Then it's asked for each picture by itself.)
  function staresIn(next, about) {
    const { view, pictures } = about, stares = looks => looks.flatMap((look, i) => (figures.blinks(look, view) === false ? [i] : []));
    const at = stares(looksOf(next, view)), all = body.eyes?.style !== 'none';
    return !at.length ? null : { all, at: all ? stares(pictures.map((_, i) => alone(about, i).look)) : at };
  }
  function worked(about) {
    const none = { out: null, begun: false, design: null, at: [], less: [], seconds: null, eyes: null, mirrored: false };
    if (!about.pictures.length) return { ...none, problem: 'none' };
    const { as, view, back, name: called } = about, { play: numbers, less } = numbersOf(about);
    const { times, stride, hit } = numbers, drawn = playback(about), pictures = numbers.pictures.map(({ ms }, i) => {
      const { art, head } = drawn[i];
      return { art, ms, ...(head && { head }) };
    });
    const made = { id: mine, name: called || UNNAMED, as, view, ...(back && { back }), ...only({ stride, times, hit }, name => numbers[name] !== undefined), pictures };
    const { colors, follows } = figures.used(about), out = { play: made, colors, follows, ...(inFile && { on: about.on ?? figures.madeOn(view, follows) }) }, notes = { ...none, begun: !!about.begun, less, seconds: secondsOf(numbers),
      late: as === 'fight' && pictures.slice(0, hit).reduce((sum, one) => sum + one.ms, 0) > 1500 };
    let { next, why: left } = withOthers(made, colors, follows);
    if (left && others) ({ next, why: left } = byItself(made, colors, follows));
    // (Another companion than it was made for, now: it can't play, but whoever colors it has it all the same. It waits.)
    const waits = WAITS.includes(left), bare = !waits ? [] : pictures.flatMap(({ art }, i) => (alone(about, i).why === 'empty' || art.every(row => /^\.*$/.test(row)) ? [i] : []));
    const read = cleanPlay(made, colors), file = !inFile || !design.id || isMadeId(design.id) || cleanAnimation({ for: design.id, ...out });
    if (!read || read.left || !file || file.left) return { ...notes, problem: 'wrong' };
    if (bare.length) return { ...notes, draft: out, problem: 'empty', at: bare };
    if (left && !waits) return { ...notes, draft: out, problem: left, at: left === 'empty' ? pictures.flatMap((_, i) => (alone(about, i).why === 'empty' ? [i] : [])) : [] };
    if (waits) return { ...notes, out, problem: left };
    return { ...notes, out, design: asBlock(ours, next), problem: null, eyes: staresIn(next, about), mirrored: view === 'side' && !!body.side.left };
  }
  const roundMs = ({ back, pictures }) => roundOfSteps({ back, steps: pictures.map(({ ms }) => [null, ms]) });
  const secondsOf = numbers => { const s = roundMs(numbers) / 1000; return s > LONG && numbers.as !== 'walk' ? s : null; };   // (a walk goes by how far it gets)
  const results = new WeakMap(), result = (about = now()) => { if (!results.has(about)) results.set(about, worked(about)); return results.get(about); };

  // How many pictures that all differ there is room for, of that size, in that moment and view. how: withOthers or byItself. (Asked
  // with the companion as it stands, in every one with the hat somewhere else: that makes each a picture of its own.)
  const mostPictures = new Map([[withOthers, new Map()], [byItself, new Map()]]);
  function mostOf(about, how) {
    const { as, view } = about, size = playbackSize(about), key = [as, view, size].join(' '), known = mostPictures.get(how);
    if (known.has(key)) return known.get(key);
    const figure = standing(view), art = figure && framed(figure.art, size, as === 'fly' ? figure.under : 0), [colors, follows] = art ? [figure.colors, figure.follows] : [about.colors, about.follows];
    const spots = [];
    for (let top = 0; top < size[1]; top++) for (let a = 0; a < size[0]; a++) for (let b = a; b < size[0] && spots.length < LIMITS.pictures; b++) spots.push({ cols: [a, b], top });
    const left = n => how(numbered({ id: mine, name: UNNAMED, as, view, pictures: spots.slice(0, n).map(head => ({ art: art ?? playback(about)[0].art, ms: LEAST_MS, head })) }).play, colors, follows).why, goes = n => !left(n);
    // (One that waits is refused with any number of them: only the limit counts, as when it's kept.)
    if (WAITS.includes(left(1))) { known.set(key, Infinity); return Infinity; }
    let lo = 0, hi = spots.length;                             // (so many go, and more than hi don't)
    for (let n = hi; lo < hi; n = Math.ceil((lo + hi) / 2)) if (goes(n)) lo = n; else hi = n - 1;
    known.set(key, lo);
    return lo;
  }
  // (One that is there twice takes no room a second time.)
  const differing = once(about => new Set(playback(about).map(({ art, head }) => JSON.stringify([art, head]))).size);
  // (Once it doesn't fit beside the others it isn't played beside them, however many pictures it has.)
  function roomIn(about) {
    if (!about.pictures.length) return 0;
    const n = differing(about), beside = mostOf(about, withOthers), most = n <= beside || !others ? beside : mostOf(about, byItself);
    return Math.max(0, Math.min(LIMITS.pictures - about.pictures.length, most - n));
  }

  // ---------- the hand ----------
  let picked = null;                                           // what the color picker took last, until another color is chosen or mixed
  let seen = true, hat = false, mark = null;                   // whether the outline of the picture before is there; the hat is tried on; "head" when its line is taken
  const size = () => (begins() ? null : sizeOf(now()));
  let mirror = false;
  const mirrors = () => !begins() && now().view === 'front' && body.faces === undefined, mirrored = () => mirrors() && mirror;
  const letterAt = ([c, r]) => shownPicture()?.art[r]?.[c] ?? '.', colorAt = square => (begins() || letterAt(square) === '.' ? null : shades(now())[letterAt(square)]);

  function paint(squares, color) {
    const about = now(), next = figures.painted(about, open, squares, color, picked);
    if (!next) return;
    runs.set(next, runOf(about) ?? { key: shownPicture().key, before: about, places: new Map() });
    keep(next);
  }
  function fill([c, r], color) { paint(figures.touching(now(), open, mirrored() ? [[c, r], [mirrorColumn(c, size()[0]), r]] : [[c, r]]), color); }

  // ---------- the same in the other pictures ----------
  // Strokes one after the other on one picture are one thing to somebody: an eye is three of them. A step -> { key, before, places }:
  // the picture they were made on, the state before the first, and where that picture's squares are in others (their rows -> placesIn).
  const runs = new WeakMap(), runOf = about => { const run = runs.get(about); return !begins() && run?.key === shownPicture()?.key ? run : null; };
  // For each picture its rows with that done in it, null where there is nothing (more) to do, or false where it has no place for it.
  // undefined instead of all that when time is up and there are more to look through. (One is each time, so it does come to an end.)
  function repeated(about, until = Infinity) {
    const { before, key, places } = runOf(about), was = before.pictures[open].art, { art } = shownPicture(), w = art[0].length, [had, has] = [before, about].map(shades), done = [], out = [], known = places.size;
    art.forEach((row, r) => [...row].forEach((ch, c) => { if (had[was[r][c]] !== has[ch]) done.push([r * w + c, ch]); }));
    for (const [i, one] of about.pictures.entries()) {
      if (one.key === key || !done.length) { out.push(null); continue; }
      // (Where something is goes by the letters from before: two can have become one since.)
      const its = before.pictures[i].art, rows = its.join(' ');
      if (!places.has(rows)) { if (places.size > known && performance.now() > until) return undefined; places.set(rows, placesIn(was, its)); }
      const to = places.get(rows), squares = [...one.art.join('')], found = done.filter(([n]) => to[n] >= 0), left = found.filter(([n, ch]) => has[squares[to[n]]] !== has[ch]);
      if (found.length * 2 < done.length) { out.push(false); continue; }
      for (const [n, ch] of left) squares[to[n]] = ch;
      out.push(left.length ? one.art.map((_, r) => squares.slice(r * w, (r + 1) * w).join('')) : null);
    }
    return out;
  }
  function elsewhere(ms = Infinity) {
    if (!runOf(now())) return null;
    const all = repeated(now(), performance.now() + ms), n = all?.filter(Boolean).length;
    return !all ? undefined : n ? { n, all: !all.includes(false) } : null;
  }

  // What is seen while something is open that changes more than squares: a color that is mixed, the hat's line that is dragged.
  function trial() {
    const { open: one } = hand;
    if (one?.kind === 'mark') return same(one.next, headShown()) ? null : one.trial?.next === one.next ? one.trial.about : (one.trial = { next: one.next, about: headedBy(one.next) }).about;
    if (one?.kind !== 'color' || !one.letter || !hand.isAnother(one)) return null;
    return (one.trial ??= figures.recolored(now(), one.was, one.to)) ?? null;
  }
  function coloring() { const was = mark !== null; mark = null; if (hand.tool !== 'select') return select.drop() || was; return was; }

  // What was copied here last: its cells, and what its letters followed. And a state with the colors a piece brought along that
  // floats over it: { of: the state somebody pasted into, next }. Its own letters can be others, when two had to become one. So it
  // counts only as long as that piece floats: `of` can be there again, by Undo.
  let copied = null, brought = null;
  const grid = () => (brought?.of === now() ? brought.next : now());
  const select = createSelection({
    hand: () => hand, art: () => (begins() ? null : grid().pictures[open].art), size, clipboard, changed, colorOf: ch => shades(grid())[ch],
    keep(art) { const about = grid(), one = about.pictures[open]; if (!same(art, one.art)) keep(withPicture(about, open, repainted(about, one, art))); },
    bring(cells) {
      const got = figures.lettered(now(), cells, copied?.cells === cells ? copied : null);
      if (!got) return null;
      brought = { of: now(), next: got.next };
      return { cells: got.cells };
    },
  });
  function copy(cuts) {
    const { piece: before } = clipboard;
    select.copy(cuts);
    if (clipboard.piece !== before) copied = { cells: clipboard.piece.cells, follows: now().follows };
  }

  // The hat's line in the picture on the grid.
  const headShown = () => headFor(now(), shownPicture());
  const headedBy = head => withPicture(now(), open, withHead(shownPicture(), head));
  const marks = () => {
    const { open: one } = hand, head = !hat || begins() ? null : one?.kind === 'mark' ? one.next : headShown();
    return head ? [{ id: 'head', part: 'head', i: 0, box: [head.cols[0], head.top, head.cols[1], head.top], how: 'head', sizes: [true, false], goes: isSet(now(), shownPicture()) }] : [];
  };
  const drag = (from, by) => { const { open: one } = hand, next = headMoved(from, one.way, by, size()); if (!same(next, one.next)) hand.goesOn('picture', () => { one.next = next; }); };

  // The color in the hand at the start: the one the companion has most of.
  const first = standing('front'), all = first?.art.join('') ?? '', [most] = [...new Set(all.replaceAll('.', ''))].sort((a, b) => all.split(b).length - all.split(a).length);
  const hand = createHand({
    tool: 'pencil', paints: ['pencil', 'fill'], color: most ? solid(first.colors[most]) : STARTER[10], size, mirrored,
    colorAt(square) { const color = colorAt(square); if (color) picked = figures.pickedUp(now(), letterAt(square)); return color; },
    hasRoom: color => begins() || figures.hasRoom(now(), color, picked),
    own: () => figures.colorsIn(trial() ?? now()).map(color => [color, color]),
    paint, fill,
    recolor({ was, to, trial: tried }) { const next = tried ?? figures.recolored(now(), was, to); if (next) keep(next); else hand.say({ at: 'colors', key: 'tooMany' }); },
    rename(text) { const called = cleanName(text), were = anew; if (called && called !== now().name) keep({ ...now(), name: called }); anew = were; },
    canUndo, coloring, takes: select.takes,
    goes: { ...select.goes, mark(one, place) { if (one.from) drag(one.begun, [0, 1].map(i => Math.round(place[i] - one.from[i]))); } },
    ends: { ...select.ends, float(one) {
      select.ends.float(one);
      if (brought?.of === now()) one.of = shownPicture().art;  // (nothing of it could be seen, so that's no step)
      brought = null;
    }, mark({ next }) { if (!same(next, headShown())) keep(headedBy(next)); } },
    back: { ...select.back, float(open) { brought = null; select.back.float(open); }, mark({ had }) { mark = had; } },
  }, { changed, release });
  function canUndo() { return anew || history.can().undo || select.isMoved() || trial() !== null; }

  // ---------- the pointer and the arrow keys ----------
  const takeHead = more => { const next = headShown(); hand.begin({ kind: 'mark', way: null, from: null, begun: next, next, had: mark, ...more }); mark = 'head'; };
  function down(place, grip = null, copies = false) {
    if (select.holds(place, copies)) return null;
    if (grip) { hand.pressed(() => { takeHead({ way: grip.way, from: place }); return true; }); return null; }
    mark = null;
    return hand.down(place, copies);
  }
  function up() { if (!select.letsGo()) hand.up(); }
  // (A color that is mixed isn't the one that was picked up, also when it's the same again, nor is one that is taken back.)
  function mix(to, ...more) { if (to !== hand.state().color) picked = null; work.mix(to, ...more); }
  function takeBack() { if (hand.open?.kind === 'pick') picked = null; return work.takeBack(); }
  function nudge(by, sizes = false) {
    if (!mark || !marks().length) return select.nudge(by);
    // (With and without Shift is one going on, until Enter. One that a pointer holds ends first.)
    if (hand.open?.kind !== 'mark' || hand.open.from) hand.act(() => takeHead());
    const { open: one } = hand;
    if (one?.kind === 'mark') { one.way = sizes ? [1, 0] : null; drag(one.next, by); }
    return true;
  }
  function confirm(square) {
    if (hand.open?.kind === 'mark') { hand.end(); return true; }
    if (mark && !square) { hand.act(() => { mark = null; }); return true; }
    return select.confirm(square);
  }

  // ---------- every action ----------
  const say = (at, key, vars) => hand.say({ at, key, vars });
  // (Another picture is another place: nothing is selected there.)
  function to(i) { open = clamp(i, 0, now().pictures.length - 1); select.drop(); mark = null; anew = false; }
  const isOne = i => Number.isInteger(i) && i >= 0 && i < now().pictures.length;
  const fits = where => { const about = now(); if (!isBegun()) return null; const [w, h] = sizeOf(about); return about.as === 'fly' ? 'fly' : (where === 'top' ? h + 1 : w + 2) > LARGEST ? 'most' : null; };
  function roomChange(grow) {
    if (begins()) return { why: 'begins' };
    const about = now();
    if (about.as === 'fly') return { why: 'fly' };
    const size = sizeOf(about), limit = grow ? [LARGEST, LARGEST] : playbackSize(about);
    if (!roomStep(size, limit, { grow, animation: true })) return { why: grow ? 'most' : 'least' };
    const clear = grow ? undefined : clearEdges(about.pictures.map(one => one.art), about.pictures.flatMap(one => [headFor(about, one), remembered(one)].filter(Boolean).map(headBox)));
    const edges = roomStep(size, limit, { grow, animation: true, clear });
    return edges ? { edges, why: null } : { why: 'drawn' };
  }
  function changePaper(edges) {
    if (!edges) return;
    const about = now(), next = withPictures(about, onPapers(about.pictures, sizeWith(sizeOf(about), edges)));
    behindTemplate.set(next, toKeep(about));
    select.drop();
    keep(next);
  }
  const work = hand.work({
    ...hand.does, ...select.does,
    choose(color) { picked = null; hand.does.choose(color); },
    chooser(from, isNew = false) { if (isNew && isBegun() && !figures.hasRoom(now())) { coloring(); say('colors', 'tooMany'); } else hand.does.chooser(from, isNew); },
    undo() { go(true); }, redo() { go(false); }, no() {},
    mirror() { if (mirrors()) mirror = !mirrored(); },

    moment(as) {
      if (!FOR_PLAY.includes(as)) return;
      const { next, why } = !has(as) ? { why: 'kind' } : begins() ? { why: whyNone(as) } : inMoment(now(), as);
      if (why) say('row', `play.not.${why}`); else if (begins()) asked = { ...asked, as }; else keep(next.isSaid || next === now() ? next : { ...next, isSaid: true }, Math.min(open, next.pictures.length - 1));
      select.drop();
    },
    look(view) { if (begins() && startsOf(asked.as).includes(view)) asked = { ...asked, view }; },
    anew(view = now().view) { if (isBegun()) { select.drop(); mark = null; anew = true; asked = { ...askedAs(now()), view }; } },
    stay() { anew = false; },
    begin(way, from = null) {
      const about = begins() ? asked : askedAs(now()), view = begins() && startsOf(about.as).includes(from) ? from : begins() ? chosenView() : about.view, made = madeOf(way, view, about.as);
      if (!made) return;
      const { as } = made, set = way !== 'still' && made.hit !== undefined ? { hit: made.hit } : {};
      const drawn = made.pictures.map(({ art, ms }) => picture(art, ms, { set: false, finds: true })), frame = as === 'fly' ? null : sizeOfArt(drawn[0].art);
      const next = { ...now(), as, view, back: !!made.back, frame, pictures: frame ? onPapers(drawn, withFree(frame)) : drawn, ...figures.begun(view), on: null, begun: true, isSaid: !!about.as, set, size: null, rise: 0 };
      select.drop(); mark = null;
      if (isBegun() || next.name === opening.name) behindTemplate.set(next, toKeep(now()));
      keep(next, 0);
    },

    show(i) { if (isOne(i)) to(i); },
    turn(by) { const n = now().pictures.length; if (n) to((open + by + n) % n); },
    add(i = open) {
      const about = now(), { pictures } = about, n = pictures.length;
      if (!isOne(i)) return;
      if (n >= LIMITS.pictures) { say('row', 'play.most', { n: LIMITS.pictures }); return; }
      // The copy takes no room in the design until it's changed.
      select.drop();
      keep(arranged(about, [...pictures.slice(0, i + 1), { ...pictures[i], key: keys++ }, ...pictures.slice(i + 1)]), i + 1);
    },
    shift(i, where) {
      const about = now(), list = about.pictures.filter((_, n) => n !== i), at = clamp(where, 0, list.length);
      if (!isOne(i) || at === i) return;
      list.splice(at, 0, about.pictures[i]);
      select.drop();
      keep(arranged(about, list), at);
    },
    remove(i = open) {
      const about = now(), { pictures } = about, least = PAIRED.includes(about.as) ? 2 : 1;
      if (!isOne(i)) return;
      if (pictures.length <= least) { say('row', 'play.least', { n: least }); return; }
      select.drop();
      keep(arranged(about, pictures.filter((_, n) => n !== i)), open < i ? open : Math.max(0, open - 1));
    },
    hit(i = open) {
      const about = now();
      if (isOne(i) && numbersOf(about).play.hit !== undefined && about.set.hit !== i) keep({ ...about, set: { ...about.set, hit: i } });
    },
    time(ms, i = null) {
      const about = now(), next = clamp(Math.round(ms) || LEAST_MS, LEAST_MS, MOST_MS), its = n => i === null || n === i;
      // (It's no other time if it shows for so long already, also where the moment made that shorter than it was set.)
      if ([about, isBegun() && numbersOf(about).play].every(one => one && one.pictures.some((one, n) => its(n) && one.ms !== next))) keep(withPictures(about, about.pictures.map((one, n) => (its(n) ? { ...one, ms: next } : one))));
    },
    thereAndBack(on) { if (isBegun() && now().back !== !!on) keep({ ...now(), back: !!on }); },
    often(n) { if (now().as === 'idle' && isBegun()) { const times = clamp(Math.round(n) || 1, 1, clock().most); if (times !== clock().times) keep({ ...now(), set: { ...now().set, times } }); } },
    more(where) {
      if (where === undefined) { changePaper(roomChange(true).edges); return; }
      if (begins()) return;
      const why = fits(where);
      if (why) { say('top', why === 'fly' ? 'play.flyRoom' : 'most', why === 'fly' ? undefined : { n: LARGEST }); return; }
      changePaper(where === 'top' ? { top: 1 } : { left: 1, right: 1 });
    },
    less() { changePaper(roomChange(false).edges); },

    repeat() {
      const about = now(), all = runOf(about) ? repeated(about) : [], n = all.filter(Boolean).length;
      if (!n) return;
      select.drop();
      keep(withPictures(about, about.pictures.map((one, i) => (all[i] ? repainted(about, one, all[i]) : one))));
      say('row', 'play.done', { n });
    },
    before(on) { seen = !!on; },
    hat(on) { hat = !!on; mark = null; },
    hold(one) { if (one === null || marks().some(({ id: other }) => other === one)) mark = one; },
    // (Worked out again from what is seen of it.)
    away(one = mark) {
      if (one !== 'head' || !marks()[0]?.goes) return;
      mark = null;
      keep(withPicture(now(), open, unset(shownPicture())));
    },
  });
  function clock(about = now()) {
    const { play: numbers } = about.pictures.length ? numbersOf(about) : {}, round = numbers ? roundMs(numbers) : 0;
    return { round, times: numbers?.times ?? null, most: numbers?.as === 'idle' ? Math.min(20, Math.floor(20000 / round)) : null };
  }
  // The number of the picture that shows before the one on the grid, or null.
  function beforeIt() {
    const { as, back, pictures: { length } } = now(), round = ['walk', 'fly', 'sleep', 'dance', 'pointer', 'travel', 'win'].includes(as);
    return open > 0 ? open - 1 : !round || length < 2 ? null : back ? 1 : length - 1;
  }
  const whyNone = as => (startsOf(as).length ? null : viewsFor(as).some(view => offered(view).length) ? 'size' : 'kind');
  // The beginnings there are, once for each moment and view. What is shown of one and what comes of a press on it are made in the same way.
  const made = new Map();
  function ways(view = chosenView(), { as } = asked) {
    const key = `${as} ${view}`;
    if (!made.has(key)) {
      const figure = standing(view);
      made.set(key, startsFrom(as, view).map(({ id, gets, more = false }) => ({ id, more, play: beginWith(id, figure, { design, view, floats: hovers, as: gets }), colors: figure.colors })));
    }
    return made.get(key);
  }
  const madeOf = (id, view, as) => ways(view, { as }).find(one => one.id === id)?.play;
  function templates() {
    const isOne = ({ id }) => id !== 'still', from = startsOf(asked.as).filter(view => startsFrom(asked.as, view).some(isOne)), chosen = chosenView(), view = from.includes(chosen) ? chosen : from[0] ?? null;
    return { ways: view ? ways(view).filter(isOne) : [], views: VIEWS.filter(one => from.includes(one)), view };
  }
  const free = () => startsOf(asked.as).map(view => ({ ...ways(view).find(({ id }) => id === 'still'), view }));

  return {
    ...work, id: mine, down, up, mix, takeBack, nudge, confirm, reach: select.reach, selected: select.selected, empty: select.empty, copy, canPaste: select.canPaste,
    now, trial, result, opening, toKeep, known: about => results.has(about), can: () => ({ undo: canUndo(), redo: history.can().redo }), size, marks, room: () => ({ more: roomChange(true).why, less: roomChange(false).why }), pictureRoom: () => roomIn(now()), fits, clock, ways: () => ways(), templates, free, colorAt, elsewhere,
    moments: () => FOR_PLAY.filter(has).map(as => ({ as, why: begins() ? whyNone(as) : inMoment(now(), as).why ?? null })),
    views: () => { const from = begins() ? startsOf(asked.as) : viewsFor(now().as); return VIEWS.filter(view => from.includes(view)); },
    state: () => ({ ...hand.state(), mirror: mirrored(), mirrors: mirrors(), begins: begins(), as: begins() ? asked.as ?? 'idle' : now().as, isSaid: begins() ? !!asked.as : now().isSaid, view: begins() ? chosenView() : now().view, open, before: seen, hat, mark: mark && marks().length ? mark : null, run: runOf(now()) }),
    row(about = trial() ?? now()) { const { pictures, hit } = about.pictures.length ? numbersOf(about).play : about; return { ...(hit !== undefined && { hit }), pictures: pictures.map(({ key, art, ms }) => ({ key, art, ms, pace: paceOf(ms) })), colors: shades(about), open, back: about.back }; },
    picture() {
      if (begins()) return null;
      const tried = trial(), about = tried ?? grid(), rows = tried ? tried.pictures[open].art : select.shown().art, before = seen ? beforeIt() : null;
      return { key: shownPicture().key, w: rows[0].length, h: rows.length, art: rows, colors: shades(about), before: before === null ? null : about.pictures[before].art, held: hand.held() };
    },
  };
}
