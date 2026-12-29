// What somebody does to a drawing, without a page: the steps that are kept, the one thing that is open right now, and
// every way to change something. The screen (editor.js) says what was pressed and shows what is true here.
//
// The tools that color, the colors, what is open and the one rule for that (whatever else is done ends it first and keeps it)
// are in hand.js, for every editor. Open here is also a rectangle that is being drawn, a selection that floats over the
// drawing, a mark (marks.js) that is being moved or made larger. Every action is one of DOES, those of the hand among them,
// and goes through its act(). Only what goes on with the open thing itself is beside them: nudge, confirm, reach ...
//
//   const work = createWork({ source, name, enablePointer }, { kept, changed, release, clipboard, built, carry })
//   enablePointer    what `pointer` says of the very first step (below)
//   kept(about)      a step was kept: { source, name }, the same object for as long as it's in the history. Where all the pictures of an animation were
//                    made in that step there is also begun, its id
//   changed(what)    something else is to be shown: 'picture' (only the grid), 'color' (that and the colors) or everything
//   release()        the pointer that is held is to be left alone until it's pressed again; true when there was one
//   clipboard        { piece }: what was copied last (pieceOf in selection.js), the same object for every drawing it's to hold for
//   built(about)     what the build step made of { source, name }, from a host that keeps it (else it's built here)
//   carry(keep)      calls keep(source) with what was colored in the animations they drew, too, if there is something to carry (carrying.js)
//   work.close()     for good: what is open is kept, as the last step there is. Whatever asked for that step goes no
//                    further when somebody closes it while being told of the step: an Undo in the middle of a stroke
//                    then keeps the stroke and undoes nothing. After it nothing is kept or changed any more.
//
// The grid is for coloring until somebody opens what is known of its eyes, arms, legs or what dangles (`about`). Then the
// marks of that are there to be taken hold of. aim says what else a press does: "eye", it takes the eye that is clicked,
// "frame", it draws a box around one, or picks the one that is clicked. Without an aim a press colors, and that closes
// what was open there.
//
// Beside the grid is one of two tabs: "body" (all of the above) and "moves", with a row for each moment, one of them open
// (`moment`). They change only what stands there: the grid is for coloring with both.
import { cleanName } from '../../engine/made-file.js';
import { same } from '../../engine/made-source.js';
import { couldBeEye, couldHaveEyes, eyeAt, foundAgain } from '../guess.js';
import { build, sideToPaint } from '../plans/free.js';
import { hasRoom } from '../room.js';
import { createHistory, hasRoomFor, LARGEST, lay, partIn, PARTS, removePlay, resize, setFacing, setFirm, setKind, setSide, SMALLEST, viewOf } from '../source.js';
import { STARTER } from './colors.js';
import { createHand, middle } from './hand.js';
import { added, colorOf, eyeTaken, framed, isBlank, lookedFor, markGone, markMoved, markSized, marksCut, marksOf, mostOf, mouthFor, partOf, readyOn, settled, tinted, without } from './marks.js';
import { keyOf, picked, placesOf } from './moves.js';
import { ownPicked } from './own-moves.js';
import { clearEdges, roomStep } from '../edges.js';
import { emptied, flipped, isMoved, laid, moved, pieceAt, pieceOf, placeFor, unchangedMove } from './selection.js';
import { areaAt, boxBetween, boxMoved, colorAt, colorsIn, filled, fitsEdges, isInside, linesLost, mirrorColumn, painted, recolored, resized, shifted, squaresIn, within } from './tools.js';

const MOST = 64;                                               // colors a drawing can have
const LEAST_ROOM = 8;
const isFar = by => by.some(v => v !== 0);

function occupiedMarks(drawing, ready) {
  const { arms, head, hanging } = drawing;
  const boxes = [...PARTS, 'mouth'].flatMap(part => partIn(drawing, part).boxes ?? []);
  for (const point of arms.turn ?? []) if (point) {
    const [c, r] = point.map(n => n / 2);
    boxes.push([Math.ceil(c) - 1, Math.ceil(r) - 1, Math.floor(c), Math.floor(r)]);
  }
  if (head) boxes.push([head.cols[0], head.top, head.cols[1], head.top]);
  for (const { at: [c, r], art } of hanging.parts ?? []) boxes.push([c, r, c + art[0].length - 1, r + art.length - 1]);
  boxes.push(...Object.values(ready?.boxes ?? {}).flat());
  if (arms.how === 'added' && !ready?.boxes.arms) {
    const w = drawing.art[0].length;
    for (const row of [arms.row, arms.right?.row]) if (row !== undefined) boxes.push([0, row, w - 1, row]);
  }
  return boxes;
}

export function createWork({ source, name = '', enablePointer = false }, { kept = () => {}, changed = () => {}, release = () => {}, clipboard = { piece: null }, built = about => build(about.source, { name: about.name }), carry = () => {} } = {}) {
  const history = createHistory({ source, name, ...(enablePointer && { pointer: true }) }), now = () => history.now();
  // A tile can switch pointer play back on even when the picture is already picked.
  // Keep the request with the step until the companion itself is used.
  const pointer = (step = now()) => !!step.pointer;
  const roomSteps = new WeakSet();
  let view = 'front';
  // Whether both sides are done at once. (Seen from the side nothing has two halves alike.) One state: the button, its key and the
  // switch beside the eyes, arms and legs all go through DOES.mirror, and everything that has another half asks here.
  const mirror = { front: !source.faces, side: false };
  let turned = new WeakMap();                                  // a step that turned the front's mirror by itself -> { from, to }
  let selection = null;                                        // the box that is selected, while nothing about it is open
  let about = null, aim = null, mark = null, hat = false;      // (see above); the id of the mark that is taken; whether the hat's line shows
  let tab = 'body', moment = null;                             // (see above)
  let eyed = null;                                             // the step that gave it its eyes, for the preview to blink once
  let plays = null;                                            // { key, about, id }: the move somebody is to see of the step they just made, once; none after an Undo or a Redo. id: of an animation of their own

  const drawn = () => viewOf(now().source, view), size = () => { const { art } = toolView() ?? now().source.front; return [art[0].length, art.length]; };
  const sides = new WeakMap();                                 // a source -> the side that is made from its front, to draw on
  const madeSide = (of = now().source) => { if (!sides.has(of)) sides.set(of, sideToPaint(of)); return sides.get(of); };
  const suggestions = new WeakMap();
  const paintedFrom = new WeakMap();
  function sideToEdit(of) {
    if (viewOf(of, 'side')) return of;
    if (!suggestions.has(of)) suggestions.set(of, withSide(of, of === now().source ? startingSide() : madeSide(of)));
    return suggestions.get(of);
  }
  const toEdit = (of = now().source) => view === 'side' ? sideToEdit(of) : of;
  const toolView = () => viewOf(toEdit(), view);
  const pickedColor = square => colorAt(toEdit(), view, square);
  // The suggestion is only kept along with a change. Letters in the same color can differ without changing any square.
  function sideInColors({ side: { art, ...parts }, colors }) {
    return { ...parts, art: art.map(row => [...row].map(ch => colors[ch]?.toLowerCase() ?? null)) };
  }
  function afterEdit(of, paper, next) {
    if (!next || of === paper) return next;
    if (next === paper || same(sideInColors(paper), sideInColors(next))) return of;
    const changed = settled(next);
    paintedFrom.set(changed, paper);
    return changed;
  }
  function paint(squares, color) {
    const of = now().source, paper = toEdit();
    const changed = paper === of ? squares : squares.filter(square => (colorAt(paper, view, square)?.toLowerCase() ?? null) !== (color?.toLowerCase() ?? null));
    keep(afterEdit(of, paper, painted(paper, view, changed, color)));
  }
  function fill([c, r], color) {
    const of = now().source, paper = toEdit();
    if (paper === of) { keep(filled(of, view, [c, r], color, mirror[view])); return; }
    const { art } = paper.side;
    paint([...areaAt(art, [c, r]), ...(mirror[view] ? areaAt(art, [mirrorColumn(c, art[0].length), r]) : [])], color);
  }

  // (False when the files have no room for it.)
  function keep(what, called = now().name, begun = null, enable = false, paper = false) {
    const next = paper || what === now().source ? what : settled(what);
    if (next === now().source && called === now().name && (!enable || pointer())) return true;
    if (!hasRoom(next, called, now().source)) { say({ at: 'top', key: 'fileFull' }); return false; }
    const stillPicked = pointer() && next.picks.pointer === now().source.picks.pointer;
    const suggestion = now().source.side?.from !== 'drawn' && paintedFrom.get(what);
    history.push({ source: next, name: called, ...((enable || stillPicked) && { pointer: true }), ...(begun && { begun }), ...(suggestion && { suggestion }) });
    if (paper) roomSteps.add(now());
    kept(now());
    return true;
  }
  // A step that turns the front's mirror along with it: Undo and Redo of that step turn it too.
  function turn(to, next, also, called) { const from = mirror.front, was = now(); mirror.front = to; if (!keepWith(also, next, called)) mirror.front = from; if (now() !== was && from !== to) turned.set(now(), { from, to }); }
  // A step that has another selection or shows another view with it (`also`). Without room for it those stay as they are, too.
  function keepWith(also, next, called) { const was = [selection, view]; also(); const fits = keep(next, called); if (!fits) [selection, view] = was; return fits; }
  // Back to coloring. True when marks were open.
  function leaveMarks() { const was = about || aim; isOther = false; if (hand.tool !== 'select') selection = null; about = aim = null; if (mark !== 'head') mark = null; return !!was; }

  // ---------- what is open ----------
  // What becomes of each when it ends.
  const ENDS = {
    // A press beside a selection only gives it up; without one it selects the square it was on.
    frame({ box, corner, had }) { selection = box ?? (had ? null : boxBetween(corner, corner, size())); },
    float(one) { keepWith(() => { selection = boxMoved(one.box, one.by, size()); }, putDownAt(one) ?? now().source); },
    // (A click on the one that is taken hold of already picks it, too: see box.)
    mark({ id, from, next }) { if (from && aim === 'frame' && next === now().source && partOf(id) === about) aim = null; keepMarks(next); },
    // A click is one square. Inside a frame that is there it picks that one, and nothing more is asked for.
    box({ box, corner, of, keys }) {
      const got = box ?? boxBetween(corner, corner, size());
      if (!got) return;
      const there = got[0] === got[2] && got[1] === got[3] && marksOf(now().source, view, of).find(one => one.box && isInside(corner, one.box));
      if (there) { mark = there.id; aim = null; return; }
      if (isBlank(drawn().art, got)) { say({ at: 'marks', key: 'nothingThere' }); return; }
      const next = framed(now().source, view, of, got, mirror[view]), other = otherView(), went = !!other && partIn(other, of).how === 'added';
      if (!next) { say({ at: 'marks', key: `enough.${of}`, vars: { n: mostOf(view, of) } }); return; }
      if (!keepMarks(next, of)) return;
      if (went) say({ at: 'marks', key: `went.${otherName()}` });
      if (of === 'mouth') aim = null;                          // (there is only one)
      // (With the keyboard the arrows go on to the next corner, so none is taken.)
      mark = keys && aim ? null : marksOf(next, view, of).find(one => String(one.box) === String(got))?.id ?? null;
    },
  };
  // What each has changed besides, for taking it back.
  const BACK = {
    frame({ had }) { selection = had; },
    float({ had }) { selection = had; },
    mark({ had }) { mark = had; },
  };
  // Whether Undo has something to do: a step, or what is open now.
  function canUndo() { return history.can().undo || isMoved(hand.open) || trial() !== null; }
  // Something was said about its eyes, arms ... False like keep(). Whoever looks at the preview sees it blink when it was about its eyes.
  function keepMarks(next, of = null) { const was = now(), fits = keep(next); if (of === 'eyes' && now() !== was) eyed = now(); return fits; }
  // How each goes on with the pointer.
  const rectangle = (open, place) => {
    const box = boxBetween(open.corner, place, size());
    if (box && (open.box || box[0] !== box[2] || box[1] !== box[3])) { open.box = box; changed('picture'); }
  };
  const GOES = {
    frame: rectangle,
    box: rectangle,
    float(open, place) {
      open.held ??= { place, by: open.by };
      floatTo([0, 1].map(i => open.held.by[i] + Math.round(place[i] - open.held.place[i])));
    },
    mark(open, place) { if (open.from) { const half = open.id.startsWith('turn') ? 2 : 1; drag(now().source, [0, 1].map(i => Math.round((place[i] - open.from[i]) * half))); } },
  };
  // question: { about: 'edge', edge, n, lost, cut } or { about: 'side' }, with what `yes` does.
  // message: { at: 'top' | 'colors' | 'locked' | 'marks' | 'moves', key, vars }.
  const hand = createHand({
    tool: 'pencil', paints: ['pencil', 'fill'], color: colorsIn(source)[0]?.[1].toLowerCase() ?? STARTER[0],
    size: () => toolView() && size(), mirrored: () => mirror[view], colorAt: pickedColor, hasRoom: one => hasRoomFor(toEdit(), one), own: () => colorsIn((trial() ?? now()).source),
    paint, fill, rename: text => keep(now().source, cleanName(text)),
    recolor: ({ letter, to, of, which }) => keep(of ? tinted(now().source, view, of, to, which) : recolored(now().source, letter, to)),
    canUndo, coloring: leaveMarks, takes, goes: GOES, ends: ENDS, back: BACK,
  }, { changed, release });
  const { act, end, take, say, ask, locked } = hand;

  // ---------- the pointer on the grid ----------
  // A press for something else than coloring: an eye, a rectangle around a part, a selection. copies: whether what is dragged is a copy,
  // and what is selected stays.
  function takes(place, copies) {
    if (!toolView()) return false;
    if (mark === 'head') { mark = null; changed('picture'); }  // (the hat's line stays there, but isn't what the arrows move any more)
    if (aim === 'eye') return true;                            // (the grid says which square was clicked: tap)
    if (aim === 'frame') { hand.begin({ kind: 'box', of: about, corner: place, box: null, keys: false }); mark = null; return true; }
    if (hand.tool !== 'select') return false;
    leaveMarks();
    if (selection && isInside(place, selection)) {
      const piece = copies ? lifted() : null;
      if (copies && !piece) say({ at: 'top', key: 'nothingThere' }); else float(selection, { piece, had: selection });
    }
    else { hand.begin({ kind: 'frame', corner: place, box: null, had: selection, keys: false }); selection = null; }
    return true;
  }
  // grip: { id, way } when it's on a mark (the grid knows where they are): it's taken hold of, by some of its sides or as a whole.
  function down(place, grip = null, copies = false) {
    const { open } = hand;
    if (open?.kind === 'float' && !copies && isInside(place, floating())) { open.held = { place, by: open.by }; return null; }   // (it's taken hold of again)
    if (!grip) return hand.down(place, copies);
    hand.pressed(() => { hand.begin({ kind: 'mark', id: grip.id, way: grip.way, from: place, next: now().source, had: mark }); mark = grip.id; return true; });
    return null;
  }
  function up() {
    const { open } = hand;
    if (isMoved(open)) { open.held = null; return; }   // (it floats until it's put down)
    hand.up();
  }

  // ---------- marks ----------
  // Whether a mark's other half goes along. Ready arms are the same two in both views, so from the side it's what holds in front.
  const inPairs = id => (partOf(id) === 'arms' && drawn()?.arms.how === 'added' ? mirror.front : mirror[view]);
  // Which of the ready arms a color is for: the one that is taken hold of, or from the side the one that is seen; null: both.
  const armTinted = () => (about !== 'arms' || mirror.front ? null : mark?.startsWith('arms:') ? Number(mark.split(':')[1]) : view === 'side' ? 0 : null);
  function drag(from, by) {
    const { open } = hand, pair = inPairs(open.id), next = open.way ? markSized(from, view, open.id, open.way, by, pair) : markMoved(from, view, open.id, by, pair);
    if (next !== open.next) hand.goesOn('picture', () => { open.next = next; });
  }
  // A click while its eyes are asked for: a press that begins on an eye and ends on it too (last: where it ended). It's kept at once,
  // with a frame around it to change. Where in front only one was found (the other one looks different, or each is done alone), the next click
  // takes the other one; on something else it's over, for one that has a single eye (`isOther`).
  let isOther = false;
  function eye(square, last = square) {
    if (aim !== 'eye' || !drawn()) return;
    const { art } = drawn(), found = couldBeEye(art, square) ? eyeAt(art, square) : null, got = found && isInside(middle(last), found.box) ? found : null;
    // (One side alone: only the one that was clicked.)
    const eyes = got && view === 'front' && !mirror.front ? { ...got, twin: null } : got;
    if (!eyes && isOther && marksOf(now().source, view, 'eyes').length) { aim = null; isOther = false; return; }
    if (!eyes) { say({ at: 'marks', key: couldHaveEyes(art) ? 'noEye' : 'noEyeYet' }); return; }
    aim = mark = null;
    keepMarks(eyeTaken(now().source, view, eyes), 'eyes');
    isOther = view === 'front' && marksOf(now().source, view, 'eyes').length === 1;
    if (isOther) aim = 'eye';
  }
  // A ready mouth: it's colored on the drawing and framed, in one step.
  function mouth(kind) {
    const { source } = now(), got = mouthFor(source, view, kind);
    if (!got) say({ at: 'marks', key: 'noMouthRoom' }); else if (!hasRoomFor(source, got.color)) say({ at: 'colors', key: 'tooMany' });
    else keepMarks(framed(painted(source, view, squaresIn(got.box), got.color), view, 'mouth', got.box), 'mouth');
  }
  const marks = () => { const of = shown(); return [...(about ? marksOf(of, view, about) : []), ...(hat && drawn() ? marksOf(of, view, 'head') : [])]; };

  // ---------- a selection ----------
  // of: the drawing under it. made: what putting it down gives, for each place it has been to: the grid shows that, and that is kept.
  function float(box, more) { hand.begin({ kind: 'float', box, by: [0, 0], held: null, of: now().source, paper: toEdit(), made: new Map(), ...more }); }
  // (null when its colors have no room there)
  function putDownAt({ box, by: far, piece, pasted, of, paper, made }, by = far) {
    if (!pasted && !isFar(by)) return of;
    if (!made.has(by.join())) {
      const next = piece ? laid(paper, view, piece, cornerOf({ box, by })) : moved(paper, view, box, by);
      const edited = afterEdit(of, paper, next);
      made.set(by.join(), edited === of || paintedFrom.has(edited) ? edited : edited && settled(edited));
    }
    return made.get(by.join());
  }
  // What the grid shows: the newest step, or with what is open now.
  function shown() { const { open } = hand, { source } = trial() ?? now(); return open?.kind === 'float' ? putDownAt(open) ?? source : source; }
  const floating = () => boxMoved(hand.open.box, hand.open.by, size()), cornerOf = ({ box, by }) => [box[0] + by[0], box[1] + by[1]];
  function floatTo(by) {
    const { open } = hand, far = within(open.box, by, size());
    if (far.join() === open.by.join()) return;
    // (One that is larger than the drawing can have more colors there than there is room for: it stays where all of it fits.)
    if (!putDownAt(open, far)) { say({ at: 'top', key: 'tooManyPasted' }); changed(); return; }
    const had = hand.state().message;
    if (had) say(null);                                        // (it fits here)
    hand.goesOn(had ? undefined : 'picture', () => { open.by = far; });
  }
  // The arrow keys move what is selected. False when there is nothing to move: they go from square to square then.
  function nudge([dx, dy], sizes = false) {
    if (hand.open?.kind === 'box') return false;
    if (mark && marks().some(one => one.id === mark)) {
      // (With and without Shift is one going on, until Enter. One that a pointer holds ends first.)
      if (hand.open?.kind !== 'mark' || hand.open.from) act(() => { hand.begin({ kind: 'mark', id: mark, way: null, from: null, next: now().source, had: mark }); });
      const { open } = hand;
      if (open?.kind === 'mark') { open.way = sizes && !mark.startsWith('turn') ? [1, 1] : null; drag(open.next, [dx, dy]); }
      return true;
    }
    if (about || hand.tool !== 'select' || hand.open?.kind === 'frame' || !selected()) return false;
    if (hand.open?.kind !== 'float') act(() => { if (selection) float(selection, { had: selection }); });
    if (hand.open?.kind !== 'float') return false;
    floatTo([hand.open.by[0] + dx, hand.open.by[1] + dy]);
    return true;
  }
  // Space or Enter with the keyboard's cursor on a square (null: it doesn't show): a rectangle begins there and ends
  // there, and what floats is put down. False when they are to do something else with that square.
  function confirm(square) {
    const { open, tool } = hand;
    if (open?.kind === 'mark' || open?.kind === 'box') { end(); return true; }
    if (!toolView()) return false;
    if (mark && !square) { act(() => { mark = null; }); return true; }   // (it's kept, and let go of)
    if (aim === 'frame' && square) { const corner = middle(square), of = about; act(() => { hand.begin({ kind: 'box', of, corner, box: boxBetween(corner, corner, size()), keys: true }); mark = null; }); return true; }
    if (about || tool !== 'select') return false;
    if (open?.kind === 'frame' || open?.kind === 'float') { end(); return true; }
    if (!square) return false;
    const corner = middle(square);
    act(() => { if (hand.tool === 'select') hand.begin({ kind: 'frame', corner, box: boxBetween(corner, corner, size()), had: null, keys: true }); });
    return true;
  }
  function reach(square) { const { open } = hand; if ((open?.kind === 'frame' || open?.kind === 'box') && open.keys) { open.box = boxBetween(open.corner, middle(square), size()); changed('picture'); } }
  function selected() {
    const { open } = hand;
    if (open?.kind === 'float') return floating();
    return open?.kind === 'frame' || open?.kind === 'box' ? open.box : selection;
  }
  // What floats is put down first, like before anything else, so Undo has it back where it was seen. But it was never
  // part of the drawing there: only what floated is taken or goes, and what was under it stays.
  // (What the action that is under way has ended, when that floated.)
  const floated = () => (hand.ended?.kind === 'float' ? hand.ended : null), wentFar = () => { const one = floated(); return one && (one.piece || isFar(one.by)) ? one : null; };
  // (null when nothing is colored there)
  function lifted() {
    const one = wentFar();
    if (!one) return pieceOf(toEdit(), view, selection);
    const piece = one.piece ?? pieceOf(one.paper, view, one.box);
    return piece && pieceAt(piece, cornerOf(one), size());
  }
  function leftBehind() {
    const one = wentFar(), of = one?.of ?? now().source, paper = one?.paper ?? toEdit();
    return one?.piece ? of : afterEdit(of, paper, emptied(paper, view, one?.box ?? selection));
  }
  function empty() { act(() => { if (selection) keep(leftBehind()); }); }
  // Into the editor's own clipboard, never the system's.
  function copy(cuts = false) {
    act(() => {
      const piece = selection && lifted();
      if (selection && !piece) say({ at: 'top', key: 'nothingThere' });
      if (!piece) return;
      clipboard.piece = piece;
      if (cuts) keep(leftBehind());
    });
  }

  // The drawing with the color or the mark that is being changed, worked out from the newest step; null when nothing is different.
  function trial() {
    const { open } = hand;
    if (open?.kind === 'mark') return open.next === now().source ? null : open.trial?.source === open.next ? open.trial : (open.trial = { source: open.next, name: now().name });
    if (open?.kind !== 'color' || !(open.letter || open.of) || !hand.isAnother(open)) return null;
    return (open.trial ??= { source: open.of ? tinted(now().source, view, open.of, open.to, open.which) : recolored(now().source, open.letter, open.to), name: now().name });
  }

  // ---------- everything else ----------
  function jump(to) {
    const before = now(), was = before.source;
    plays = null;
    to();
    const next = now().source;
    selection = null;
    const at = view;
    // To where something changed, if that isn't what is being looked at.
    const paper = roomSteps.has(to === history.undo ? before : now());
    if (view === 'side' && (next.faces || (!paper && next.side === was.side && next.front !== was.front))) view = 'front';
    else if (view === 'front' && next.front === was.front && next.side !== was.side && next.side?.from === 'drawn' && was.side?.from === 'drawn') view = 'side';
    if (view !== at) aim = mark = null;
    kept(now());
  }
  // A side that was drawn is thrown away only after a yes, once there is something on it.
  function withoutSide(does) { const { side } = now().source; if (side?.from === 'drawn' && (/[^.]/.test(side.art.join('')) || PARTS.some(part => side[part].how === 'added'))) ask({ about: 'side', does }); else does(); }
  // A side of its own with nothing on it, as large as the one that is shown.
  const FOUND = { how: 'auto', boxes: [] }, emptySide = () => ({ art: (madeSide() ?? now().source.front).art.map(row => '.'.repeat(row.length)), ...Object.fromEntries(PARTS.map(part => [part, FOUND])) });
  const startingSide = () => built(now()).notes?.includes('side-gone') ? emptySide() : madeSide();
  const withSide = (of, side) => side ? setSide(of, { from: 'drawn', ...side }) : of;

  function roomChange(grow) {
    const { source: of, name } = now(), at = drawn() ? view : 'front', drawing = viewOf(of, at);
    const { art } = drawing, size = [art[0].length, art.length], limit = grow ? [LARGEST, LARGEST] : [LEAST_ROOM, LEAST_ROOM];
    if (!roomStep(size, limit, { grow })) return { why: grow ? 'most' : 'least' };
    const clear = grow ? undefined : clearEdges([art], occupiedMarks(drawing, readyOn(of, at)));
    const edges = roomStep(size, limit, { grow, clear });
    if (!edges) return { why: 'drawn' };
    const next = resize(of, at, edges, { paper: true });
    const back = Object.fromEntries(Object.entries(edges).map(([edge, n]) => [edge, -n]));
    if (next === of || !same(resize(next, at, back, { paper: true }), of)) return { why: 'drawn' };
    if (!hasRoom(next, name, of)) return { why: 'most' };
    return { next, why: null };
  }

  function changeRoom(grow) {
    const before = now(), { next } = roomChange(grow);
    if (!next) return;
    selection = null;
    keep(next, before.name, null, false, true);
  }
  const DOES = {
    ...hand.does,
    undo() { if (unchangedMove(hand.ended, now().source)) selection = hand.ended.had; else if (history.can().undo) { const back = turned.get(now()); jump(history.undo); if (back) mirror.front = back.from; } },
    redo() { if (history.can().redo) { jump(history.redo); const again = turned.get(now()); if (again) mirror.front = again.to; } },
    look(next) { selection = aim = mark = null; view = next; },
    // (Once somebody has switched it themselves, no Undo or Redo of an earlier step does.)
    mirror() { if (!toolView()) { locked(); return; } mirror[view] = !mirror[view]; if (view === 'front') turned = new WeakMap(); },
    chooser(from, isNew = false) {
      // (One that isn't in the drawing yet becomes another one that isn't: that needs room too.)
      const colors = colorsIn(now().source), isMore = isNew || !colors.some(([, one]) => one.toLowerCase() === from.toLowerCase());
      if (isMore && colors.length >= MOST) { leaveMarks(); say({ at: 'colors', key: 'tooMany' }); } else hand.does.chooser(from, isNew);
    },
    flip(way) { if (selection) { const of = now().source, paper = toEdit(); keep(afterEdit(of, paper, flipped(paper, view, selection, way))); } },
    unselect() { selection = null; },
    // What was copied floats over the drawing until it's put down, also in another view or another drawing.
    paste() {
      const { piece } = clipboard;
      if (!piece) return;
      if (!toolView()) { locked(); return; }
      take('select');
      const [c, r] = placeFor(piece, size()), box = [c, r, c + piece.size[0] - 1, r + piece.size[1] - 1];
      if (lay(toEdit(), view, piece, [c, r])) float(box, { piece, pasted: true, had: null });
      else say({ at: 'top', key: 'tooManyPasted' });
      selection = null;
    },
    shift(by) {
      const drawing = toolView();
      if (!drawing) return;
      const of = now().source, paper = toEdit(), next = shifted(paper, view, by);
      if (next === paper && PARTS.some(part => drawing[part].how === 'added')) say({ at: 'top', key: 'readyHolds' }); else keep(afterEdit(of, paper, next));
    },
    more() { changeRoom(true); },
    less() { changeRoom(false); },
    // One line of squares more (1) or less (-1) at an edge. Before colored ones go it says how many, and asks.
    edge(edge, way) {
      if (!drawn()) return;
      const { asked } = hand, of = now().source, n = (asked?.edge === edge ? asked.n : 0) - way, cut = { [edge]: -n };
      if (!n) return;
      if (!fitsEdges(of, view, cut)) { say({ at: 'top', ...(n < 0 ? { key: 'most', vars: { n: LARGEST } } : { key: 'least', vars: { n: SMALLEST } }) }); return; }
      const next = resized(of, view, cut), lost = n > 0 ? linesLost(of, view, edge, n) : 0, gone = n > 0 ? marksCut(of, next, view) : null, does = () => keep(resized(now().source, view, cut));
      if (next === of) { say({ at: 'top', key: 'readyHolds' }); return; }
      if (lost || gone) ask({ about: 'edge', edge, n, lost, cut: gone, does }); else does();
    },
    kind(next) { leaveMarks(); const changedTo = setKind(now().source, next); keep(['front', 'side'].reduce((of, one) => foundAgain(of, one), changedTo)); },
    firm(on) { const was = now(); keep(setFirm(was.source, on)); if (now() !== was) plays = { key: 'hop', about: now() }; },
    faces(on) { aim = mark = null; const does = () => turn(!on, setFacing(now().source, on), () => { selection = null; if (on) view = 'front'; }); if (on) withoutSide(does); else does(); },
    // isNew: one to draw begins with nothing on it, else with what is made from the front.
    side(from, isNew = false) {
      aim = mark = null;
      const of = now().source;
      if (from === of.side?.from) return;
      if (from !== 'drawn') { withoutSide(() => keepWith(() => { selection = null; }, setSide(now().source, { from }))); return; }
      const next = isNew ? withSide(of, emptySide()) : sideToEdit(of);
      if (next !== of) keepWith(() => { selection = null; }, next); else locked();
    },
    yes() { hand.asked?.does(); },
    no() {},
    // What is known of its eyes, mouth, arms, legs or what dangles, open to be looked at and changed; the same again closes
    // it. As long as no eyes are known the next click is to be on one, and as long as no mouth is the next press frames it.
    known(part) {
      const same = about === part;
      leaveMarks();
      if (same || !drawn()) return;
      selection = null; about = part;
      const first = { eyes: 'eye', mouth: 'frame' }[part];
      if (first && !marksOf(now().source, view, part).length && partIn(drawn(), part).how !== 'none') aim = first;
    },
    aim(next, part = about) { if (!drawn() || !part) return; const same = aim === next && about === part; selection = mark = null; about = part; aim = same ? null : next; isOther = false; },
    tap: eye,
    hold(id) { if (id === null || marks().some(one => one.id === id)) mark = id; },
    ready(kind) { if (!drawn() || !about) return; aim = mark = null; if (about === 'mouth') { mouth(kind); return; } const other = otherView(), stays = other && ['auto', 'painted'].includes(other[about].how) && other[about].boxes.length; if (keepMarks(added(now().source, view, about, kind), about) && stays) say({ at: 'marks', key: `stay.${otherName()}.${about}` }); },
    // The color of the ready ones.
    tint() { const value = drawn()?.[about]; if (value?.how !== 'added') return; const which = armTinted(), was = colorOf(value, which ?? 0); hand.change(was, { of: about, which, two: which === null && was !== colorOf(value, 1) }); },
    none(part = about) { if (!drawn() || !part) return; aim = mark = null; keep(without(now().source, view, part)); },
    find() { if (!drawn() || !about) return; mark = null; isOther = false; if (about === 'eyes') aim = 'eye'; else { aim = null; keep(lookedFor(now().source, view, about)); } },
    away(id = mark) { if (!id || !drawn()) return; keep(markGone(now().source, view, id, inPairs(id))); mark = null; },
    hat(on) { hat = !!on; if (mark === 'head') mark = null; },
    // Its moves (moves.js). A click on one is one step, and the preview plays it, also when it has that one already.
    tab(next) { if (next !== tab) { leaveMarks(); tab = next; } },
    moment(as) { moment = moment === as ? null : as; },
    animate(as, id) {
      const { source, key, full } = picked(now().source, built(now()).design ?? null, as, id);
      if (full) { say({ at: 'moves', key: 'twelve' }); return; }
      if (!keep(source)) return;
      plays = key && { key, about: now() };
    },
    // The animations they drew for it themselves (own-moves.js): a click on one, and one that goes.
    animateOwn(id) {
      const { source, key, full } = ownPicked(now().source, id);
      if (full) { say({ at: 'moves', key: 'twelve' }); return; }
      if (!keep(source, now().name, null, source.picks.pointer === id)) { say({ at: 'moves', key: 'fileFull' }); return; }
      plays = key && { key, about: now(), id };
    },
    removeOwn(id) { keep(removePlay(now().source, id)); },
    // Back from drawing one, which is a screen of its own (play-visit.js). All of that is this one step, and none when nothing is
    // different. used: it's to be played now; says: why it isn't picked although it was to be (play-draft.js). begun: whether all of
    // its pictures were made there.
    visited({ source, id, used = false, says = null, begun = false }) {
      if (!keep(source, now().name, begun ? id : null, used && source.picks.pointer === id)) return;
      const play = source.plays?.find(one => one.id === id);
      if (!play || !placesOf(source.kind).includes(play.as)) return;
      moment = play.as;
      if (says) say({ at: 'moves', key: says }); else if (used) plays = { key: keyOf(play.as, id), about: now(), id };
    },
    // Another beginning in the place of all there is, chosen at the first question that somebody went back to. It's one step: Undo has the rest.
    anew(source, called) { leaveMarks(); tab = 'body'; moment = null; turn(!source.faces, source, () => { selection = null; view = 'front'; }, called); },
    // What was colored goes into them, too. (Asked only here, once what was open is a step: that has to go in as well.)
    carry() { carry(source => keep(source)); },
    // To one of them, in its row. (One for a moment it hasn't any more stands under the rows.)
    see(id) { const play = now().source.plays?.find(one => one.id === id); if (!play) return; DOES.tab('moves'); if (placesOf(now().source.kind).includes(play.as)) moment = play.as; },
    // To where somebody adds what a move needs: in front, because that is what counts (arms only at the side don't move).
    needs(part) { selection = aim = mark = null; view = 'front'; tab = 'body'; about = part; },
  };
  const otherName = () => (view === 'front' ? 'side' : 'front'), otherView = () => viewOf(now().source, otherName());

  return {
    ...hand.work(DOES),
    down, up, nudge, confirm, reach, empty, copy,
    now, pointer, can: () => ({ undo: canUndo(), redo: history.can().redo }), drawn, size, selected, trial, madeSide,
    room: () => ({ more: roomChange(true).why, less: roomChange(false).why }),
    suggestion: () => drawn() ? null : toolView(), colorAt: pickedColor, canEdit: () => !!toolView(),
    canPaste: () => !!clipboard.piece,
    // What the grid shows: the squares of a view, with what is open in them. held: a stroke, over them.
    picture() {
      const source = shown(), paper = toEdit(source);
      return { source, colors: paper.colors, art: viewOf(paper, view)?.art ?? null, ready: readyOn(paper, view)?.squares ?? [], held: hand.held() };
    },
    // The marks there are to take hold of, [] when nothing is open: see marksOf. eyed, plays: see above.
    marks, eyed: () => eyed, plays: () => plays,
    // The color of the ready ones that are open, or null: of the arm that would get another one.
    tinting: () => { const value = drawn()?.[about]; return value?.how === 'added' ? colorOf(value, armTinted() ?? 0) : null; },
    state: () => ({ ...hand.state(), view, mirror: mirror[view], about, aim, mark: mark && marks().some(one => one.id === mark) ? mark : null, hat, tab, moment }),
  };
}
