// The work of the editor in which somebody makes an animation of a companion, without a page: its pictures, when it plays, and
// every action. The hand (hand.js) has the tools, the colors and the rule that one thing is open at a time; play-selection.js has the
// selection; engine/beginnings.js makes the pictures to begin from and the numbers nobody has to set. Here is what a person does with
// them, and what comes out: an animation as it's kept (cleanPlay in engine/own-file.js), or why there is none yet.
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
// Colors. A picture has letters, and what a letter shows in is what the companion shows there: the color of what it follows
// (`follows`), else its own. Two letters with one color stay two as long as there's room. Which letter a square gets:
//   colored       (pencil and fill, with both halves at once too, and a piece that was copied from somewhere else) one that has that
//                 color all the while, of several the one with the most squares, else a new one. So white next to the white of an eye
//                 stays white in a blink, and one who colors that eye larger has squares there that don't shut with it
//   picked up     the very letter of the square the color picker was on, also one that shuts with the eyes, until another color is
//                 chosen or mixed. If nothing has it any more it's a color like any other
//   as it was     its own: what has that color already and is colored in it again, and what is moved, turned over, or copied here
//   recolored     (one color changed in all pictures) its own, which follows nothing from then on. A reserved letter stays as it
//                 is, and its squares get another one: one of the source's that has the new color all the while, else a new one
//   begun with    (the companion as it stands) the source's that has that color: standingFigure
// A new letter is one that no step Undo knows has, as long as there are some, and one that nothing has any more is left out in the end
// (out.colors).
// There can be 32 letters in a file, 64 with those of a source. When all are in use and one more is needed, two that show in one
// color become one, in the same step. First two that follow the same, or nothing: they were never to be told apart. Else the
// one with the fewest squares becomes another one, and in some skins those squares have another color then. In the companion's own
// look nothing changes, whatever its eyes do, whatever it wears and wherever it faces: a letter that shuts with the eyes, turns
// over, flickers, comes off with a hat, is drawn over one, isn't under clothes or is a little see-through only becomes one that
// does the same. A reserved one never goes, but another can become it. No hat moves. "tooMany" is said when there are no such two,
// so before there are 32 colors only where some of them do something of that kind.
//
// Known limits. What a move of the companion draws in other letters for a while (pose.swap: what floats in a slime's tummy) isn't
// known here: two that only differ in that can become one. And a kept animation that is opened again knows a color that was changed
// by where most of its squares are: where most of them were moved besides, its hats can count as set by hand, and stay where they
// are when a head is moved.
import { airborne, ownTravel } from '../../engine/catalog.js';
import { limbColors } from '../../engine/arms.js';
import { mainOf } from '../../engine/at-rest.js';
import { asBlock, asDrawing } from '../../engine/block.js';
import { COLOR_LETTERS, LIMITS, PAINT_LETTERS, drawnAs, kindOf } from '../../engine/design-check.js';
import { layPlays } from '../../engine/lay-plays.js';
import { cleanName, isMadeId, newMadeId } from '../../engine/made-name.js';
import { LARGEST, same } from '../../engine/made-source.js';
import { cleanAnimation, cleanPlay } from '../../engine/own-file.js';
import { isSwitched } from '../../engine/play-moments.js';
import { roundMs as roundOfSteps } from '../../engine/play-pictures.js';
import { crouches } from '../../engine/crouches.js';
import { lookFor, skinsFor } from '../../engine/skins.js';
import { standingFigure } from '../../engine/standing.js';
import { begin as beginWith, beginnings, hasMoment, headIn, headOn, numbered, retimed } from '../../engine/beginnings.js';
import { createHistory } from '../source.js';
import { seenOn } from '../ways-seen.js';
import { STARTER } from './colors.js';
import { createHand } from './hand.js';
import { FOR_PLAY } from './moment-order.js';
import { createSelection } from './play-selection.js';
import { clearEdges, roomStep, rowsIn, sizeWith } from '../edges.js';
import { placesIn } from './same-squares.js';
import { areaAt, mirrorColumn } from './tools.js';

export const PACES = { quick: 100, normal: 200, slow: 400 };   // ms a picture shows
const paceOf = ms => (ms < 150 ? 'quick' : ms < 300 ? 'normal' : 'slow');
const PAIRED = ['walk', 'fly'];   // (paired: they want two pictures)
const SUITS = [...FOR_PLAY.filter(as => as !== 'fight'), 'fight'];   // the moments a movement gets by itself, the first it can be. (A bug comes to everybody, a duel needs another companion.)
const UNNAMED = 'My animation', LONG = 20, IN_FILE = 32;       // s a round takes until it's said, and colors an animation's own file has
const WAITS = ['kind', 'size'];                               // why one that can be kept can't play: the companion is another than when it was made
export const LEAST_MS = 80, MOST_MS = 5000;
const FREE = { top: 5, sides: [3, 2, 1, 0] };                  // the room around what it begins with: rows, and columns at each side, as many of them as there can be

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const solid = color => color.slice(0, 7).toLowerCase();
const only = (of, keeps) => Object.fromEntries(Object.entries(of).filter(([ch]) => keeps(ch)));
const swapped = (art, to) => art.map(row => { const next = [...row].map(ch => to[ch] ?? ch).join(''); return next === row ? row : next; });
// What `of` works out for something, once for each.
const once = of => { const known = new WeakMap(); return one => { if (!known.has(one)) known.set(one, of(one)); return known.get(one); }; };

// ---------- the frame of a picture ----------
// Its squares in a frame of w by h, its middle in the middle and its lowest row `down` rows under the frame's. null: one that is
// colored would be outside.
function framed(art, [w, h], down = 0) {
  const dc = Math.floor(w / 2) - Math.floor(art[0].length / 2), dr = h - art.length + down, rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (let r = 0; r < art.length; r++) for (let c = 0; c < art[r].length; c++) {
    if (art[r][c] === '.') continue;
    if (rows[r + dr]?.[c + dc] === undefined) return null;
    rows[r + dr][c + dc] = art[r][c];
  }
  return rows.map(row => row.join(''));
}
// It with room around, as far as a picture can be so large.
const sizeOfArt = art => [art[0].length, art.length];
const withFree = ([w, h]) => [w + 2 * FREE.sides.find(n => w + 2 * n <= LARGEST), Math.min(h + FREE.top, LARGEST)];
const offset = ([w, h], [wide, high]) => [Math.floor(wide / 2) - Math.floor(w / 2), high - h];
const headAt = ({ cols, top }, [dx, dy]) => ({ cols: cols.map(c => c + dx), top: top + dy });
const headBox = ({ cols: [left, right], top }) => [left, top, right, top];
const clipHead = ({ cols, top }, [w, h]) => ({ cols: cols.map(c => clamp(c, 0, w - 1)), top: clamp(top, 0, h - 1) });
const remembered = one => one.cut && same(one.cut.head, one.head) ? one.cut.at : one.head;

// Only the paper moves. A hat can have both its visible line and the place
// it had before the animation changed moments.
function onPaper(pictures, size) {
  const by = offset(sizeOfArt(pictures[0].art), size);
  return pictures.map(one => ({ ...one, art: rowsIn(one.art, size, by),
    ...(one.head && { head: headAt(one.head, by) }),
    ...(one.cut && { cut: { head: headAt(one.cut.head, by), at: headAt(one.cut.at, by) } }) }));
}
// All pictures in another frame, with their hats, or null. A hat for which there is no room sits on the edge, and `cut` has where it
// would be: as long as nobody puts it somewhere else it's there again when there is room.
function inFrame(pictures, [w, h], down = 0) {
  const all = pictures.map(({ cut, ...one }) => {
    const dc = Math.floor(w / 2) - Math.floor(one.art[0].length / 2), dr = h - one.art.length + down, art = framed(one.art, [w, h], down);
    if (!one.head) return { ...one, art };
    const at = headAt(remembered({ ...one, cut }), [dc, dr]), head = clipHead(at, [w, h]);
    return { ...one, art, head, ...(!same(head, at) && { cut: { head, at } }) };
  });
  return all.every(one => one.art) ? all : null;
}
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

  // Its own letters and limbs with their colors, and all a letter is drawn as.
  const named = { ...body.palette, ...limbColors(body) }, changes = drawnAs(body);

  // ---------- the companion as it stands ----------
  const VIEWS = ['front', 'side'].filter(view => mainOf(design, view)), stands = {};
  // The colors of a source, to make it of. An animation can have added a letter that always shows in the color of its eyes (see
  // Colors). What is made of it gets one letter for a color: the added one only where the companion shows that color all the while,
  // too, else the one that shuts. The other is passed over.
  const sourceColors = () => {
    const played = new Set((others?.plays ?? []).flatMap(({ pictures }) => pictures.flatMap(({ art }) => [...art.join('')]))), always = new Set(Object.keys(named).filter(to => changes(to).length === 1).map(to => solid(named[to])));
    const rank = ch => { const stays = !follows[ch] || changes(follows[ch]).length === 1; return always.has(solid(colors[ch])) ? +stays : !stays ? 2 : played.has(ch) ? 0 : 1; };
    const isPassed = ch => Object.keys(colors).some(one => solid(colors[one]) === solid(colors[ch]) && rank(one) > rank(ch));
    return Object.fromEntries(Object.entries(colors).map(([ch, color]) => [ch, isPassed(ch) ? `${solid(color)}ff` : color]));
  };
  // From a view: { figure, head, alike, plain }: the figure all is made of, where its hat sits, its letters -> the first one with the
  // same color, and the figure in only those. figure null: nothing can be made of it.
  function standing(view) {
    if (!stands[view]) {
      const figure = standingFigure(design, view, inFile ? {} : { colors: sourceColors(), later }), first = {}, alike = Object.fromEntries(Object.entries(figure?.colors ?? {}).map(([ch, color]) => [ch, (first[solid(color)] ??= ch)]));
      stands[view] = { figure, head: figure && headOn(figure, design, view), alike, plain: figure && { ...figure, art: swapped(figure.art, alike) } };
    }
    return stands[view];
  }
  function viewsFor(as) {
    if (as === 'walk') return [...VIEWS].reverse();
    if (as !== 'fly') return VIEWS;
    const ways = ownTravel(design);
    return ways.length ? [...new Set(ways.flatMap(way => seenOn(way, VIEWS.includes('side'))))] : VIEWS;
  }
  // The beginnings there are from a view, whatever for, and those for a moment (null: nobody has said one) with the moment each gets.
  const offers = {}, offered = view => (offers[view] ??= standing(view).figure ? beginnings(standing(view).figure, { design, view, floats: hovers }).filter(({ id }) => id !== 'crouch' || crouches(design)) : []);
  const getsIn = (way, view, as) => (as ? [as] : SUITS).find(one => way.as.includes(one) && viewsFor(one).includes(view));
  const startsFrom = (as, view) => offered(view).flatMap(way => { const gets = getsIn(way, view, as); return gets ? [{ ...way, gets }] : []; }), startsOf = as => (as ? viewsFor(as) : VIEWS).filter(view => startsFrom(as, view).length);

  // ---------- the states ----------
  // about: { name, as, view, back, pictures, colors, follows, on, set, size, rise, frame, was, isSaid }
  //   pictures  [{ key, art, ms, head, set, finds, cut, spare }]. ms: as somebody has it, also where the moment makes it shorter.
  //             head: where a hat sits. finds: it's still to be worked out. set: whether somebody said it. (undefined: it came with
  //             the animation. Another place than would be found was set by somebody: isSet.)  cut: see inFrame
  //             spare: it's there only because the moment wants two
  //   set       { times, stride, hit }, those that aren't to be worked out
  //   size      flying: how large the pictures were before.  rise: how many rows they were lifted when it stopped flying
  //   frame     the minimum playback frame for a non-flying moment, from the saved pictures or the template
  //   was       letter -> the letter of the standing figure it was, for finding its head in a picture
  //   isSaid    whether somebody said what it's for, or it got that by itself
  let keys = 0;
  const picture = (art, ms, more) => ({ key: keys++, art, ms, ...more });
  const givenColors = colors ?? {}, usedAtFirst = new Set(play?.pictures.flatMap(({ art }) => [...art.join('')]) ?? []);
  // The letters that aren't this animation's alone.
  const shared = new Set([...(reserved ?? []), ...Object.keys(givenColors).filter(ch => !usedAtFirst.has(ch))]);
  const opening = opened(), history = createHistory(opening), now = () => history.now(), places = new WeakMap();   // places: a step -> { before, after }: the picture it was made on, and the one that was shown then
  // An untouched replacement and blank changes to the paper leave the draft where it was.
  const behindTemplate = new WeakMap();
  const toKeep = about => behindTemplate.get(about) ?? (about.pictures.length ? about : opening);
  const taken = new Set([...Object.keys(givenColors), ...(reserved ?? []), ...later]);   // the letters any step has, and those that come last
  let open = 0, anew = false;                                  // the picture on the grid; whether somebody chooses once more how to begin
  let asked = { as: !play && wanted && has(wanted) && startsOf(null).length ? wanted : null, view: null };   // what is chosen for beginning (as null: nobody has said it, view null: the usual one)
  const askedAs = about => ({ as: about.isSaid ? about.as : null, view: about.view });

  function opened() {
    const empty = { name: cleanName(play?.name ?? name), as: 'idle', view: 'front', back: false, pictures: [], colors: givenColors, follows, on: null, set: {}, size: null, rise: 0, frame: null, was: {}, isSaid: false };
    if (!play) return empty;
    const { as, view, back = false, times, stride, hit, pictures } = play, numbers = only({ times, stride, hit }, name => ({ times, stride, hit })[name] !== undefined);
    const proposed = retimed({ as, view, ...(back && { back }), pictures }, { design, floats: hovers }).play;
    const drawn = pictures.map(({ art, ms, head }) => picture(art, ms, { head })), frame = as === 'fly' ? null : sizeOfArt(pictures[0].art);
    return { ...empty, as, view, back, frame, isSaid: true, pictures: frame ? onPaper(drawn, withFree(frame)) : drawn, on: on ?? null, was: null, set: only(numbers, name => name === 'hit' || proposed?.[name] !== numbers[name]) };
  }
  const isBegun = () => now().pictures.length > 0, begins = () => anew || !isBegun(), shownPicture = () => now().pictures[open];
  const chosenView = () => { const from = startsOf(asked.as); return from.includes(asked.view) ? asked.view : from[0] ?? 'front'; };

  function keep(next, to = open) {
    if (next === now()) return;
    places.set(next, { before: open, after: to });
    for (const ch of Object.keys(next.colors)) taken.add(ch);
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

  // ---------- its colors ----------
  // What a letter follows, "" for nothing, and letter -> the color it shows in.
  const followed = ({ follows: to }, ch) => (Object.hasOwn(named, to[ch] ?? '') ? to[ch] : '');
  const shades = once(about => Object.fromEntries(Object.entries(about.colors).map(([ch, color]) => [ch, solid(named[followed(about, ch)] ?? color)])));
  // How many squares each letter has, in a picture and in all of them, and which there are.
  const inArt = once(art => { const count = new Map(); for (const row of art) for (const ch of row) if (ch !== '.') count.set(ch, (count.get(ch) ?? 0) + 1); return count; });
  const squaresOf = once(about => { const count = new Map(); for (const { art } of about.pictures) for (const [ch, n] of inArt(art)) count.set(ch, (count.get(ch) ?? 0) + n); return count; });
  const lettersIn = once(about => new Set(squaresOf(about).keys()));
  // Whether a letter shows in its color all the while.
  const steady = (about, ch) => { const to = followed(about, ch); return !to || changes(to).length === 1; };
  // All a letter does in the companion's own look: what it's drawn as while a number on it is turned over, a light blinks, its
  // eyes shut or look aside and another light flickers, one over the other as in artBody (rig.js), what its eyes make of it, and
  // whether it comes off with a hat. Two that do the same can't be told apart there.
  const { reads = [], blink, flicker, hat: cap, eyes: { closed, gaze } = {}, opacity, overHat, dress, level } = body, looks = [closed, gaze?.left, gaze?.right], does = {};
  const SWAPS = [[Object.fromEntries(reads.flatMap(row => [...row].map((ch, i) => [ch, row.at(-1 - i)])))], blink ? [{ [blink.letter]: blink.off }] : [], looks, flicker?.frames ?? []];
  // How one is drawn: its color, how much of what is behind it shows through, and whether it's over a hat, under clothes and going
  // round in a bowl that turns.
  const drawnSo = (one, color = named[one]) => [solid(color), color.slice(7).toLowerCase(), opacity?.[one] ?? 1, ...[overHat, dress, level?.turns].map(some => !!some?.includes(one))];
  // (One that follows nothing is drawn as one of the companion's with that color, if there is any: layPlays. Where one of those is
  // drawn in a way of its own it does only the same as others that follow nothing.)
  const doneBy = (to, color) => JSON.stringify([looks.map(swap => swap?.[to] ?? null), !!to && !!cap?.letters.includes(to),
    SWAPS.reduce((all, swaps) => all.flatMap(one => [one, ...swaps.map(swap => swap?.[one] ?? one)]), [to]).map(one => drawnSo(one, named[one] ?? color))]);
  function doing(about, ch) {
    const to = followed(about, ch), color = solid(about.colors[ch]);
    return (does[to || color] ??= to || Object.keys(body.palette).every(one => solid(named[one]) !== color || same(drawnSo(one), drawnSo('', color))) ? doneBy(to, color) : color);
  }
  // In how many of its skins two letters show in two colors.
  const worn = {}, inSkins = (about, ch) => { const to = followed(about, ch); return (worn[to || about.colors[ch]] ??= skinsFor(design).map(key => (to ? lookFor(design, key).color(`@${to}`, 0, 0, 0) : about.colors[ch]).toLowerCase())); };
  const apart = (about, [a, b]) => { const [one, other] = [a, b].map(ch => inSkins(about, ch)); return one.filter((color, i) => color !== other[i]).length; };

  let picked = null;                                           // { ch, color, to }: what the color picker took last, and what that followed
  const pickedIn = (about, color) => (picked?.color === color && lettersIn(about).has(picked.ch) && shades(about)[picked.ch] === color && followed(about, picked.ch) === picked.to ? picked.ch : null);
  // Those that can't be given to another color, `used` being the ones in the pictures: these, and what something else has. And
  // one that isn't in use, or null.
  const MOST = inFile ? IN_FILE : PAINT_LETTERS.length, inUse = (about, used) => new Set([...used, ...[...shared].filter(ch => !inFile || Object.hasOwn(about.colors, ch))]);
  function freeLetter(about, used) {
    const busy = inUse(about, used), first = fits => [...PAINT_LETTERS].find(ch => !busy.has(ch) && fits(ch));
    // (Best one no step has. Then one of a step that was undone, and only then one of those that come last.)
    return busy.size >= MOST ? null : first(ch => !taken.has(ch) && !Object.hasOwn(about.colors, ch)) ?? first(ch => !later.includes(ch)) ?? first(() => true);
  }
  // When all are in use: [the letter that goes, the one it becomes], or null when none can. They do the same, and one that something
  // else has never goes. Best are two that follow the same, or nothing; else the one with the fewest squares goes, and becomes the
  // one that fewest skins show in another color, of several the one with the most squares. (One that a file has and no picture goes
  // first, and becomes nothing.)
  function pairIn(about, used) {
    const busy = [...inUse(about, used)], idle = inFile && busy.find(ch => !used.has(ch)), count = squaresOf(about), n = ch => count.get(ch) ?? 0;
    if (idle) return [idle, null];
    const pairs = busy.filter(ch => !shared.has(ch)).flatMap(ch => busy.filter(one => one !== ch && doing(about, one) === doing(about, ch)).map(one => [ch, one])), differ = ([a, b]) => followed(about, a) !== followed(about, b);
    return pairs.sort((p, q) => differ(p) - differ(q) || n(p[0]) - n(q[0]) || apart(about, p) - apart(about, q) || n(q[1]) - n(p[1]))[0] ?? null;
  }
  // The state with room for one more letter: { next }, or { next, goes, stays } when two had to become one for that. null: there is
  // none left. Not a square of it looks another way, and no hat moves.
  function withRoom(about, used = lettersIn(about)) {
    if (inUse(about, used).size < MOST) return { next: about };
    const [goes, stays] = pairIn(about, used) ?? [];
    if (!goes) return null;
    const without = of => only(of, ch => ch !== goes), pictures = about.pictures.map(one => ({ ...settled(about, one), ...(inArt(one.art).has(goes) && { art: swapped(one.art, { [goes]: stays }) }) }));
    return { next: { ...about, colors: without(about.colors), follows: without(about.follows), was: without(wasIn(about)), pictures }, goes, stays };
  }
  // The letter for a color somebody chose, one that always shows in it: { ch, next } with the state that has it, and goes and stays
  // as above. null when there is none left. exact: the letter it is to be if there is one, whatever that does.
  function letterFor(about, color, used = lettersIn(about), exact = pickedIn(about, color)) {
    const shown = shades(about), busy = inUse(about, used), count = squaresOf(about), n = ch => count.get(ch) ?? 0;
    const known = exact ?? Object.keys(about.colors).filter(ch => shown[ch] === color && steady(about, ch)).sort((a, b) => busy.has(b) - busy.has(a) || n(b) - n(a))[0];
    if (busy.has(known)) {
      // Once its last square is gone, a color from the standing figure can be the source's plain color again.
      if (!exact && !used.has(known) && about.follows[known] && !follows[known] && solid(about.colors[known]) === color) {
        return { ch: known, next: { ...about, follows: only(about.follows, ch => ch !== known) } };
      }
      return { ch: known, next: about };
    }
    const room = withRoom(about, used);
    if (!room) return null;
    const { next, goes, stays } = room, ch = known ?? freeLetter(next, [...used].filter(one => one !== goes)), without = of => only(of, one => one !== ch);
    return { ...room, ch, ...(!known && { next: { ...next, colors: { ...next.colors, [ch]: color }, follows: without(next.follows), was: without(wasIn(next)) } }) };
  }
  // Every square that shows in one color gets another, each letter by itself: the state after it, or null when there is none left.
  function recolored(about, from, to) {
    // (A source has one letter for a color: what is reserved there and has it already takes it in, but for one that changes with the eyes.)
    const intoOf = (about, ch) => { const shown = shades(about); return Object.keys(shown).find(one => one !== ch && shown[one] === to && steady(about, one) && (shared.has(one) || (shared.has(ch) && lettersIn(about).has(one)))); };
    const itsOf = about => [...lettersIn(about)].filter(ch => shades(about)[ch] === from), room = itsOf(about).some(ch => shared.has(ch) && !intoOf(about, ch)) ? withRoom(about) : { next: about };
    if (!room) return null;
    const { next: start } = room, before = wasIn(start), swap = {};
    let next = { ...start, was: before }, last = null;
    // (Beside the old one, so the color keeps its place in the row.)
    const put = (ch, letter) => Object.fromEntries(Object.entries(next.colors).filter(([one]) => one === ch || one !== letter).flatMap(([one, color]) => (one !== ch ? [[one, color]] : letter === ch ? [[ch, to]] : [[ch, color], [letter, to]])));
    for (const ch of itsOf(start)) {
      const into = intoOf(start, ch);
      if (into) { swap[ch] = into; continue; }
      // (What is reserved stays as it is, its squares get another one. With one letter left they share it: they are one color now.)
      const free = shared.has(ch) ? freeLetter(next, [...lettersIn(start), ...Object.values(swap)]) : ch, letter = free ?? last;
      if (letter !== ch) { swap[ch] = letter; last = letter; }
      if (free) next = { ...next, colors: put(ch, letter), follows: only(next.follows, one => one !== letter), was: { ...next.was, [letter]: before[ch] } };
    }
    return { ...next, pictures: start.pictures.map(one => ({ ...settled(start, one), art: swapped(one.art, swap) })) };
  }

  // ---------- where its hat sits ----------
  // A picture's letters as those of the figure it was made from: by what they follow, else by where they are, else by their color.
  const wasIn = once(about => {
    if (about.was) return about.was;
    const { figure, head } = standing(about.view), shown = shades(about), its = Object.keys(figure?.colors ?? {}), lies = {};
    // (Where they are: with the hats over each other more than half of a letter's squares lie on squares of one of the figure's.)
    if (figure) for (const { art, head: at } of about.pictures) if (at) art.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.' || followed(about, ch)) return;
      const on = figure.art[r - at.top + head.top]?.[c - at.cols[0] + head.cols[0]] ?? '.', count = (lies[ch] ??= {});
      count[on] = (count[on] ?? 0) + 1;
    }));
    const under = ch => Object.keys(lies[ch] ?? {}).find(on => on !== '.' && lies[ch][on] * 2 > squaresOf(about).get(ch));
    return Object.fromEntries(Object.keys(shown).flatMap(ch => { const one = its.find(f => about.follows[ch] && figure.follows[f] === about.follows[ch]) ?? under(ch) ?? its.find(f => solid(figure.colors[f]) === shown[ch]); return one ? [[ch, one]] : []; }));
  });
  const heads = new WeakMap();                                 // rows -> { was, head }
  // (Letters with one color count as one, so nothing is found somewhere else when two have become one.)
  function headFound(about, art, was = wasIn(about)) {
    const { plain, head, alike } = standing(about.view);
    if (!plain) return null;
    if (heads.get(art)?.was !== was) heads.set(art, { was, head: headIn(plain, head, art.map(row => row.replace(/[^.]/g, ch => alike[was[ch]] ?? '?'))) });
    return heads.get(art).head;
  }
  // A picture's rows as they play. The same rows as long as neither the picture nor what they play in is another: what is
  // remembered goes by the rows (heads, alones), so a stroke in one of 24 pictures doesn't have all of them looked at again.
  const cuts = new WeakMap();                                  // rows on the paper -> { of, rows }
  function rowsPlayed(about, art) {
    const frame = playbackSize(about), of = `${frame} ${about.as === 'fly'}`;
    if (cuts.get(art)?.of !== of) cuts.set(art, { of, rows: rowsIn(art, frame, offset(sizeOfArt(art), frame)) });
    return cuts.get(art).rows;
  }
  const paperHeads = once(() => new WeakMap());
  function headOnPaper(about, art) {
    const known = paperHeads(about);
    if (known.has(art)) return known.get(art);
    const head = headFound(about, rowsPlayed(about, art)), on = head && headAt(head, offset(playbackSize(about), sizeOfArt(art)));
    known.set(art, on);
    return on;
  }
  const headFor = (about, one) => (one.finds ? headOnPaper(about, one.art) : one.head) ?? undefined;
  const isSet = (about, one) => one.set ?? (!!one.head && !same(one.head, headOnPaper(about, one.art)));
  // One whose hat stays where it is, however its squares or their letters change.
  const settled = (about, { finds, ...one }) => ({ ...one, head: headFor(about, { ...one, finds }), set: isSet(about, one) });

  // ---------- its pictures and its moment ----------
  const withPictures = (about, pictures, more) => ({ ...about, ...more, pictures });
  const withPicture = (about, i, one, more) => withPictures(about, about.pictures.map((other, n) => (n === i ? one : other)), more);
  // One whose hat is worked out (again), and the same picture with other squares.
  const unset = ({ cut, ...one }) => ({ ...one, head: undefined, set: false, finds: true });
  const repainted = (about, one, art) => (isSet(about, one) ? { ...one, art, set: true } : unset({ ...one, art }));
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
    const under = standing(about.view).figure?.under ?? 0, [one, other] = pictures;
    if (!PAIRED.includes(as) && pictures.length === 2 && other.spare && same(one.art, other.art) && one.ms === other.ms && same(headFor(about, one) ?? null, headFor(about, other) ?? null)) pictures = [one];
    if (as === 'fly') {
      if (!viewsFor('fly').includes(about.view)) return { why: 'view' };
      // (As large as the main drawing, and there where that is: its last row is `under` rows over the lowest square.)
      const main = mainOf(design, about.view);
      size = sizeOf(about); pictures = inFrame(pictures.map(one => settled(about, one)), [main[0].length, main.length], under + rise);
      if (!pictures) return { why: 'size' };
    } else if (about.as === 'fly') {
      const [w, h] = sizeOf(about), { top, bottom, wide } = edgesOf(pictures);
      rise = Math.max(0, bottom + 1 - h - under);              // (nothing is under the ground)
      const high = h + under + rise, next = [Math.max(size?.[0] ?? w, wide), Math.max(size?.[1] ?? Math.min(high, LARGEST), high - top)];
      if (next[1] > LARGEST) return { why: 'size' };
      pictures = inFrame(pictures.map(one => settled(about, one)), next, -under - rise);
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
      const art = rowsPlayed(about, one.art), at = one.finds ? headOnPaper(about, one.art) : one.head;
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
  // Which pictures its eyes aren't found in: null when it blinks in all of them, or never does.
  function staresIn(next, about) {
    const { view, pictures } = about;
    if (!standing(view).figure?.parts.eyes.length) return null;
    const looks = looksOf(next, view), { style, closed = {} } = body.eyes ?? {}, numbers = list => list.flatMap((no, i) => (no ? [i] : []));
    if (style !== 'none') return looks.every(({ eyes }) => eyes?.length) ? null : { all: true, at: numbers(pictures.map((_, i) => !alone(about, i).look?.eyes?.length)) };
    const shuts = art => art.some(row => [...row].some(ch => Object.hasOwn(closed, ch))), at = numbers(looks.map(({ art }) => !shuts(art)));
    return at.length && Object.keys(closed).length ? { all: false, at } : null;
  }
  const onNow = (view, to) => { const art = mainOf(design, view), its = new Set([...art.join('').replaceAll('.', ''), ...Object.values(to)]); return { view, palette: { ...only(body.palette, ch => its.has(ch)), ...limbColors(body) }, art: [...art] }; };
  function worked(about) {
    const none = { out: null, begun: false, design: null, at: [], less: [], seconds: null, eyes: null, mirrored: false };
    if (!about.pictures.length) return { ...none, problem: 'none' };
    const { as, view, back, name: called } = about, { play: numbers, less } = numbersOf(about);
    const { times, stride, hit } = numbers, drawn = playback(about), pictures = numbers.pictures.map(({ ms }, i) => {
      const { art, head } = drawn[i];
      return { art, ms, ...(head && { head }) };
    });
    const made = { id: mine, name: called || UNNAMED, as, view, ...(back && { back }), ...only({ stride, times, hit }, name => numbers[name] !== undefined), pictures };
    // (Without the letters that only this one had, and hasn't any more.)
    const stays = ch => shared.has(ch) || lettersIn(about).has(ch), colors = only(about.colors, stays), follows = only(about.follows, ch => stays(ch) || !Object.hasOwn(about.colors, ch));
    const out = { play: made, colors, follows, ...(inFile && { on: about.on ?? onNow(view, follows) }) }, notes = { ...none, begun: !!about.begun, less, seconds: secondsOf(numbers),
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
    const { figure } = standing(view), art = figure && framed(figure.art, size, as === 'fly' ? figure.under : 0), [colors, follows] = art ? [figure.colors, figure.follows] : [about.colors, about.follows];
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
  let seen = true, hat = false, mark = null;                   // whether the outline of the picture before is there; the hat is tried on; "head" when its line is taken
  const size = () => (begins() ? null : sizeOf(now()));
  let mirror = false;
  const mirrors = () => !begins() && now().view === 'front' && body.faces === undefined, mirrored = () => mirrors() && mirror;
  const letterAt = ([c, r]) => shownPicture()?.art[r]?.[c] ?? '.', colorAt = square => (begins() || letterAt(square) === '.' ? null : shades(now())[letterAt(square)]);

  function paint(squares, color) {
    const about = now(), { art } = shownPicture(), shown = shades(about), left = new Map(squaresOf(about)), rows = new Map();
    // (One that has that color already keeps its letter. A letter whose last squares these are isn't in use any more.)
    for (const [c, r] of squares) {
      const ch = art[r]?.[c];
      if (ch === undefined || (shown[ch] ?? null) === color || rows.get(r)?.has(c)) continue;
      if (!rows.has(r)) rows.set(r, new Set());
      rows.get(r).add(c);
      if (ch !== '.') left.set(ch, left.get(ch) - 1);
    }
    const got = !rows.size ? null : color === null ? { ch: '.', next: about } : letterFor(about, color, new Set([...left.keys()].filter(ch => left.get(ch))));
    if (!got) return;
    const { ch, next } = got, one = next.pictures[open], colored = withPicture(next, open, repainted(next, one, one.art.map((row, r) => (rows.has(r) ? [...row].map((was, c) => (rows.get(r).has(c) ? ch : was)).join('') : row))));
    runs.set(colored, runOf(about) ?? { key: one.key, before: about, places: new Map() });
    keep(colored);
  }
  function fill([c, r], color) {
    const shown = shades(now()), art = shownPicture().art.map(row => [...row].map(ch => shown[ch] ?? '')), [w] = size();
    paint([...areaAt(art, [c, r]), ...(mirrored() ? areaAt(art, [mirrorColumn(c, w), r]) : [])], color);
  }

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
    if (one?.kind === 'mark') return same(one.next, headShown()) ? null : one.trial?.next === one.next ? one.trial.about : (one.trial = { next: one.next, about: withHead(one.next) }).about;
    if (one?.kind !== 'color' || !one.letter || !hand.isAnother(one)) return null;
    return (one.trial ??= recolored(now(), one.was, one.to)) ?? null;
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
    // (What was copied here keeps its letters where they are still the same. From anywhere else it's colors somebody chose.)
    bring(cells) {
      const mine = copied?.cells === cells, to = new Map();
      let next = now();
      for (const [, , color, ch] of cells) {
        if (to.has(`${color} ${ch}`)) continue;
        const got = letterFor(next, color, new Set([...lettersIn(next), ...to.values()]), mine && shades(next)[ch] === color && followed(next, ch) === followed(copied, ch) ? ch : null);
        if (!got) return null;
        for (const [one, letter] of to) if (letter === got.goes) to.set(one, got.stays);
        to.set(`${color} ${ch}`, got.ch); next = got.next;
      }
      brought = { of: now(), next };
      return { cells: cells.map(([c, r, color, ch]) => [c, r, to.get(`${color} ${ch}`)]) };
    },
  });
  function copy(cuts) {
    const { piece: before } = clipboard;
    select.copy(cuts);
    if (clipboard.piece !== before) copied = { cells: clipboard.piece.cells, follows: now().follows };
  }

  // The hat's line in the picture on the grid.
  const headShown = () => headFor(now(), shownPicture());
  const withHead = head => withPicture(now(), open, { ...shownPicture(), head, set: true, finds: false });
  function headMoved({ cols: [a, b], top }, way, [dx, dy]) {
    const [w, h] = size();
    if (way) return { cols: way[0] < 0 ? [clamp(a + dx, 0, b), b] : [a, clamp(b + dx, a, w - 1)], top };
    const by = clamp(dx, -a, w - 1 - b);
    return { cols: [a + by, b + by], top: clamp(top + dy, 0, h - 1) };
  }
  const marks = () => {
    const { open: one } = hand, head = !hat || begins() ? null : one?.kind === 'mark' ? one.next : headShown();
    return head ? [{ id: 'head', part: 'head', i: 0, box: [head.cols[0], head.top, head.cols[1], head.top], how: 'head', sizes: [true, false], goes: isSet(now(), shownPicture()) }] : [];
  };
  const drag = (from, by) => { const { open: one } = hand, next = headMoved(from, one.way, by); if (!same(next, one.next)) hand.goesOn('picture', () => { one.next = next; }); };

  // The color in the hand at the start: the one the companion has most of.
  const { figure: first } = standing('front'), all = first?.art.join('') ?? '', [most] = [...new Set(all.replaceAll('.', ''))].sort((a, b) => all.split(b).length - all.split(a).length);
  const hand = createHand({
    tool: 'pencil', paints: ['pencil', 'fill'], color: most ? solid(first.colors[most]) : STARTER[10], size, mirrored,
    colorAt(square) { const color = colorAt(square), ch = letterAt(square); if (color) picked = { ch, color, to: followed(now(), ch) }; return color; },
    hasRoom: color => begins() || letterFor(now(), color) !== null,
    own() { const about = trial() ?? now(), shown = shades(about), its = lettersIn(about); return [...new Set(Object.keys(about.colors).filter(ch => its.has(ch)).map(ch => shown[ch]))].map(color => [color, color]); },
    paint, fill,
    recolor({ was, to, trial: tried }) { const next = tried ?? recolored(now(), was, to); if (next) keep(next); else hand.say({ at: 'colors', key: 'tooMany' }); },
    rename(text) { const called = cleanName(text), were = anew; if (called && called !== now().name) keep({ ...now(), name: called }); anew = were; },
    canUndo, coloring, takes: select.takes,
    goes: { ...select.goes, mark(one, place) { if (one.from) drag(one.begun, [0, 1].map(i => Math.round(place[i] - one.from[i]))); } },
    ends: { ...select.ends, float(one) {
      select.ends.float(one);
      if (brought?.of === now()) one.of = shownPicture().art;  // (nothing of it could be seen, so that's no step)
      brought = null;
    }, mark({ next }) { if (!same(next, headShown())) keep(withHead(next)); } },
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
    const about = now(), next = withPictures(about, onPaper(about.pictures, sizeWith(sizeOf(about), edges)));
    behindTemplate.set(next, toKeep(about));
    select.drop();
    keep(next);
  }
  const work = hand.work({
    ...hand.does, ...select.does,
    choose(color) { picked = null; hand.does.choose(color); },
    chooser(from, isNew = false) { if (isNew && isBegun() && !withRoom(now())) { coloring(); say('colors', 'tooMany'); } else hand.does.chooser(from, isNew); },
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
      const { figure } = standing(view), { as } = made;
      const set = way !== 'still' && made.hit !== undefined ? { hit: made.hit } : {};
      // (Of what is shared only what nobody else has said yet is new.)
      const drawn = made.pictures.map(({ art, ms }) => picture(art, ms, { set: false, finds: true })), frame = as === 'fly' ? null : sizeOfArt(drawn[0].art);
      const next = { ...now(), as, view, back: !!made.back, frame, pictures: frame ? onPaper(drawn, withFree(frame)) : drawn, colors: inFile ? { ...figure.colors } : { ...givenColors, ...only(figure.colors, ch => !Object.hasOwn(givenColors, ch)) },
        follows: { ...figure.follows, ...(inFile ? {} : follows) }, on: null, begun: true, isSaid: !!about.as, set, size: null, rise: 0, was: Object.fromEntries(Object.keys(figure.colors).map(ch => [ch, ch])) };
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
      const { figure } = standing(view);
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
