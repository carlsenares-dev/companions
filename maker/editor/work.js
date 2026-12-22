// What somebody does to a drawing, without a page: the steps that are kept, the one thing that is open right now, and
// every way to change something. The screen (editor.js) says what was pressed and shows what is true here.
//
// Open is what has begun and isn't a step yet: a stroke, a fill or a color that is picked while the pointer is held, a
// rectangle that is being drawn, a selection that floats over the drawing, a mark (marks.js) that is being moved or made
// larger, a color that is being changed, a name that is being typed. There is one at a time, and one rule for all of them:
//
//   Whatever else is done ends it first (finish): what it has done so far is kept as one step, as if it had been let go
//   just there. Only Escape and a press the system breaks off take it back (takeBack). The pointer that is still down
//   then does nothing until it's pressed again (release).
//
// Every action is one of DOES and goes through act(), which sees to that. So no action has to think of it, and a new one
// can't forget it. Only what goes on with the open thing itself is beside them: move, nudge, mix, typing ...
//
//   const work = createWork({ source, name }, { kept, changed, release, clipboard })
//   kept(about)      a step was kept: { source, name }, the same object for as long as it's in the history
//   changed(what)    something else is to be shown: 'picture' (only the grid), 'color' (that and the colors) or everything
//   release()        the pointer that is held is to be left alone until it's pressed again; true when there was one
//   clipboard        { piece }: what was copied last (pieceOf in ../source.js), the same object for every drawing it's to hold for
//   work.close()     for good: what is open is kept, as the last step there is. Whatever asked for that step goes no
//                    further when somebody closes it while being told of the step: an Undo in the middle of a stroke
//                    then keeps the stroke and undoes nothing. After it nothing is kept or changed any more.
//
// The grid is for coloring until somebody opens what is known of its eyes, arms, legs or what dangles (`about`). Then the
// marks of that are there to be taken hold of. aim says what else a press does: "eye", it takes the eye that is clicked,
// "frame", it draws a box around one. Without an aim a press colors, and that closes what was open there.
import { cleanName } from '../../engine/made-file.js';
import { couldBeEye, eyeAt, foundAgain } from '../guess.js';
import { sideToPaint } from '../plans/free.js';
import { createHistory, hasRoomFor, LARGEST, lay, move, partIn, PARTS, pieceOf, setFacing, setFirm, setKind, setSide, SMALLEST, viewOf } from '../source.js';
import { STARTER } from './colors.js';
import { added, colorOf, eyeTaken, framed, isBlank, lookedFor, markGone, markMoved, markSized, marksCut, marksOf, mostOf, mouthAgain, partOf, readyOn, tinted, unmixed, without } from './marks.js';
import { boxBetween, boxMoved, colorAt, colorsIn, createStroke, emptied, filled, fitsEdges, flipped, isInside, laid, linesLost, moved, painted, pieceAt, placeFor, recolored, resized, shifted, tipAt, within } from './tools.js';

const LAST = 8, MOST = 64;                                     // colors remembered; colors a drawing can have
const PAINTS = ['pencil', 'fill'];                             // the tools that use the color in the hand
const middle = square => square.map(v => v + 0.5);
const isFar = by => by.some(v => v !== 0);

export function createWork({ source, name = '' }, { kept = () => {}, changed = () => {}, release = () => {}, clipboard = { piece: null } } = {}) {
  const history = createHistory({ source, name }), now = () => history.now();
  let view = 'front', tool = 'pencil', tip = 1, color = colorsIn(source)[0]?.[1].toLowerCase() ?? STARTER[10];
  // Whether both sides are done at once. (Seen from the side nothing has two halves alike.) One state: the button, its key and the
  // switch beside the eyes, arms and legs all go through DOES.mirror, and everything that has another half asks here.
  const mirror = { front: !source.faces, side: false };
  let turned = new WeakMap();                                  // a step that turned the front's mirror by itself -> { from, to }
  let mixed = [], last = [];                                   // colors somebody mixed that aren't drawn yet, and the last ones used
  let selection = null;                                        // the box that is selected, while nothing about it is open
  let open = null, closed = false;                             // open: { kind, ... }, see ENDS
  let floated = null;                                          // what floated until the action that is under way: that, and `of`, the drawing under it
  let about = null, aim = null, mark = null, hat = false;      // (see above); the id of the mark that is taken; whether the hat's line shows
  let eyed = null;                                             // the step that gave it its eyes, for the preview to blink once
  let plays = null;                                            // { key, about }: the move somebody is to see of the step they just made, once; none after an Undo or a Redo
  // Said until something else is done. question: { about: 'edge', edge, n, lost, cut }, { about: 'side' } or { about: 'eye',
  // boxes }, with what `yes` does. message: { at: 'top' | 'colors' | 'locked' | 'marks', key, vars }.
  let question = null, asked = null, message = null;

  const drawn = () => viewOf(now().source, view), size = () => { const { art } = drawn() ?? now().source.front; return [art[0].length, art.length]; };
  const sides = new WeakMap();                                 // a source -> the side that is made from its front, to draw on
  const madeSide = (of = now().source) => { if (!sides.has(of)) sides.set(of, sideToPaint(of)); return sides.get(of); };

  function keep(what, called = now().name) {
    const next = what === now().source ? what : mouthAgain(unmixed(what));
    if (next === now().source && called === now().name) return;
    history.push({ source: next, name: called });
    kept(now());
  }
  // A step that turns the front's mirror along with it: Undo and Redo of that step turn it too.
  function turn(to, next) { const from = mirror.front, was = now(); mirror.front = to; keep(next); if (now() !== was && from !== to) turned.set(now(), { from, to }); }
  const uses = one => { last = [one, ...last.filter(other => other !== one)].slice(0, LAST); };
  function take(next) { if (next !== 'select') selection = null; tool = next; leaveMarks(); }
  // Back to coloring.
  function leaveMarks() { about = aim = null; if (mark !== 'head') mark = null; }
  function hasRoom(one) { const ok = hasRoomFor(now().source, one); if (!ok) message = { at: 'colors', key: 'tooMany' }; return ok; }
  const locked = () => { message = { at: 'locked' }; };

  // ---------- what is open ----------
  // What becomes of each when it ends: one step, or what it was for.
  const ENDS = {
    stroke({ stroke, paint }) { if (paint) uses(paint); keep(painted(now().source, view, stroke.squares(), paint)); },
    fill({ square }) { if (!square) return; uses(color); keep(filled(now().source, view, square, color, mirror[view])); },
    pick() { take('pencil'); },
    // A press beside a selection only gives it up; without one it selects the square it was on.
    frame({ box, corner, had }) { selection = box ?? (had ? null : boxBetween(corner, corner, size())); },
    float({ box, by, piece }) { selection = boxMoved(box, by, size()); keep(piece ? laid(now().source, view, piece, cornerOf({ box, by })) ?? now().source : moved(now().source, view, box, by)); },
    color(one) {
      const { letter, to, of, which } = one;
      if (!isAnother(one)) return;
      uses(to);
      if (of) { keep(tinted(now().source, view, of, to, which)); return; }
      if (letter) { keep(recolored(now().source, letter, to)); return; }
      mixed = [to, ...mixed.filter(one => one !== to)].slice(0, LAST);
      if (!PAINTS.includes(tool)) take('pencil');
    },
    mark({ next }) { keepMarks(next); },
    // A click is one square.
    box({ box, corner, of, keys }) {
      const got = box ?? boxBetween(corner, corner, size());
      if (!got) return;
      if (isBlank(drawn().art, got)) { message = { at: 'marks', key: 'nothingThere' }; return; }
      const next = framed(now().source, view, of, got, mirror[view]), other = otherView(), went = !!other && partIn(other, of).how === 'added';
      if (!next) { message = { at: 'marks', key: `enough.${of}`, vars: { n: mostOf(view, of) } }; return; }
      keepMarks(next, of);
      if (went) message = { at: 'marks', key: `went.${otherName()}` };
      if (of === 'mouth') aim = null;                          // (there is only one)
      // (With the keyboard the arrows go on to the next corner, so none is taken.)
      mark = keys && aim ? null : marksOf(next, view, of).find(one => String(one.box) === String(got))?.id ?? null;
    },
    name({ to }) { keep(now().source, cleanName(to)); },
  };
  // What each has changed besides, for taking it back.
  const BACK = {
    pick({ before }) { color = before; },
    frame({ had }) { selection = had; },
    float({ had }) { selection = had; },
    color({ before }) { color = before; },
    mark({ had }) { mark = had; },
  };
  // Whether Undo has something to do: a step, or what is open now.
  const canUndo = () => history.can().undo || (open?.kind === 'float' && (isFar(open.by) || !!open.pasted)) || trial() !== null;
  // Something was said about its eyes, arms ... Whoever looks at the preview sees it blink when it was about its eyes.
  function keepMarks(next, of = null) { const was = now(); keep(next); if (of === 'eyes' && now() !== was) eyed = now(); }
  function finish() {
    if (!open) return;
    const was = open;
    open = null;                                               // (first: whoever is told of the step may ask for the drawing)
    ENDS[was.kind](was);
  }
  // Before whatever is done next.
  function putDown() { floated = open?.kind === 'float' ? { ...open, of: now().source } : null; finish(); }
  function end() { if (open) { release(); finish(); changed(); } }
  // False when there was nothing. (A finger that rests on the grid has opened nothing yet, but would when it's lifted.)
  function takeBack() {
    const held = release(), was = open;
    if (!was) return !!held;
    open = null;
    BACK[was.kind]?.(was);
    changed();
    return true;
  }
  // For whoever wants all there is. (A chooser in which nothing is changed yet stays: there is nothing in it, and somebody
  // may be fetching the code of a color from another window.)
  function settle() { if (open?.kind !== 'color' || isAnother(open)) end(); }
  // The window went to the back or got another size, or another finger touched something.
  function leave() { release(); settle(); }

  function close() { release(); finish(); closed = true; }

  // The one way to everything in DOES.
  function act(does) {
    release();
    putDown();
    if (closed) return;
    asked = question; question = message = null;
    does();
    asked = null;
    changed();
  }

  // ---------- the pointer on the grid ----------
  // down, move and up are one press. The first two give the squares a stroke has got just then, as { squares, color }.
  // copies: whether what is dragged is a copy, and what is selected stays.
  function start(place, copies) {
    if (!drawn()) { locked(); return; }
    if (aim === 'eye') return;                                 // (the grid says which square was clicked: tap)
    if (aim === 'frame') { open = { kind: 'box', of: about, corner: place, box: null, keys: false }; mark = null; return; }
    leaveMarks();
    if (tool === 'pencil' || tool === 'eraser') {
      const paint = tool === 'pencil' ? color : null, [width, height] = size();
      if (paint && !hasRoom(paint)) return;
      open = { kind: 'stroke', paint, stroke: createStroke({ width, height, tip, mirror: mirror[view] }) };
    } else if (tool === 'fill') {
      if (hasRoom(color)) open = { kind: 'fill', square: boxBetween(place, place, size()) && tipAt(place) };
    } else if (tool === 'picker') open = { kind: 'pick', before: color };
    else if (tool === 'select') {
      if (selection && isInside(place, selection)) open = { kind: 'float', box: selection, by: [0, 0], held: null, piece: copies ? lifted() : null, had: selection };
      else { open = { kind: 'frame', corner: place, box: null, had: selection, keys: false }; selection = null; }
    }
  }
  function goOn(places) {
    if (open?.kind === 'stroke') return { squares: places.flatMap(place => open.stroke.to(place)), color: open.paint };
    const place = places.at(-1);
    if (open?.kind === 'pick') { const got = colorAt(now().source, view, tipAt(place)); if (got) color = got.toLowerCase(); changed('color'); }
    else if (open?.kind === 'frame' || open?.kind === 'box') {
      const box = boxBetween(open.corner, place, size());
      if (box && (open.box || box[0] !== box[2] || box[1] !== box[3])) { open.box = box; changed('picture'); }
    } else if (open?.kind === 'float') {
      open.held ??= { place, by: open.by };
      floatTo([0, 1].map(i => open.held.by[i] + Math.round(place[i] - open.held.place[i])));
    } else if (open?.kind === 'mark' && open.from) { const half = open.id.startsWith('turn') ? 2 : 1; drag(now().source, [0, 1].map(i => Math.round((place[i] - open.from[i]) * half))); }
    return null;
  }
  // grip: { id, way } when it's on a mark (the grid knows where they are): it's taken hold of, by some of its sides or as a whole.
  function down(place, grip = null, copies = false) {
    if (open?.kind === 'float' && !copies && isInside(place, floating())) { open.held = { place, by: open.by }; return null; }   // (it's taken hold of again)
    const told = open || question || message;
    putDown();
    if (closed) return null;
    question = message = null;
    const marking = about || aim;
    if (grip) { open = { kind: 'mark', id: grip.id, way: grip.way, from: place, next: now().source, had: mark }; mark = grip.id; changed(); return null; }
    if (mark === 'head') mark = null;
    start(place, copies);
    if (told || marking || message || !open || open.kind === 'frame') changed();
    return open ? goOn([place]) : null;
  }
  function up() {
    if (!open || open.kind === 'color' || open.kind === 'name') return;
    if (open.kind === 'float' && (isFar(open.by) || open.pasted)) { open.held = null; return; }   // (it floats until it's put down)
    finish();
    changed();
  }

  // ---------- marks ----------
  // Whether a mark's other half goes along. Ready arms are the same two in both views, so from the side it's what holds in front.
  const inPairs = id => (partOf(id) === 'arms' && drawn()?.arms.how === 'added' ? mirror.front : mirror[view]);
  // Which of the ready arms a color is for: the one that is taken hold of, or from the side the one that is seen; null: both.
  const armTinted = () => (about !== 'arms' || mirror.front ? null : mark?.startsWith('arms:') ? Number(mark.split(':')[1]) : view === 'side' ? 0 : null);
  function drag(from, by) {
    const pair = inPairs(open.id), next = open.way ? markSized(from, view, open.id, open.way, by, pair) : markMoved(from, view, open.id, by, pair);
    if (next === open.next) return;
    const was = canUndo();
    open.next = next;
    changed(was === canUndo() ? 'picture' : undefined);
  }
  // A click while its eyes are asked for: a press that begins on an eye and ends on it too (last: where it ended).
  const taken = got => { aim = mark = null; keepMarks(eyeTaken(now().source, view, got), 'eyes'); };
  function eye(square, last = square) {
    if (aim !== 'eye' || !drawn()) return;
    const { art } = drawn(), found = couldBeEye(art, square) ? eyeAt(art, square) : null, got = found && isInside(middle(last), found.box) ? found : null;
    // (One side alone: only the one that was clicked.)
    const eyes = got && view === 'front' && !mirror.front ? { ...got, twin: null } : got;
    if (!eyes) message = { at: 'marks', key: 'noEye' }; else if (eyes.sure) taken(eyes);
    else question = { about: 'eye', boxes: [eyes.box, eyes.twin].filter(Boolean), does: () => taken(eyes) };
  }
  const marks = () => { const of = (trial() ?? now()).source; return [...(about ? marksOf(of, view, about) : []), ...(hat && drawn() ? marksOf(of, view, 'head') : [])]; };

  // ---------- a selection ----------
  const floating = () => boxMoved(open.box, open.by, size()), cornerOf = ({ box, by }) => [box[0] + by[0], box[1] + by[1]];
  function floatTo(by) {
    const far = within(open.box, by, size());
    if (far.join() === open.by.join()) return;
    const was = canUndo();
    open.by = far;
    changed(was === canUndo() ? 'picture' : undefined);
  }
  // The arrow keys move what is selected. False when there is nothing to move: they go from square to square then.
  function nudge([dx, dy], sizes = false) {
    if (open?.kind === 'box') return false;
    if (mark && marks().some(one => one.id === mark)) {
      // (With and without Shift is one going on, until Enter. One that a pointer holds ends first.)
      if (open?.kind !== 'mark' || open.from) act(() => { open = { kind: 'mark', id: mark, way: null, from: null, next: now().source, had: mark }; });
      if (open?.kind === 'mark') { open.way = sizes && !mark.startsWith('turn') ? [1, 1] : null; drag(open.next, [dx, dy]); }
      return true;
    }
    if (about || tool !== 'select' || open?.kind === 'frame' || !selected()) return false;
    if (open?.kind !== 'float') act(() => { if (selection) open = { kind: 'float', box: selection, by: [0, 0], held: null, had: selection }; });
    if (open?.kind !== 'float') return false;
    floatTo([open.by[0] + dx, open.by[1] + dy]);
    return true;
  }
  // Space or Enter with the keyboard's cursor on a square (null: it doesn't show): a rectangle begins there and ends
  // there, and what floats is put down. False when they are to do something else with that square.
  function confirm(square) {
    if (open?.kind === 'mark' || open?.kind === 'box') { end(); return true; }
    if (!drawn()) return false;
    if (mark && !square) { act(() => { mark = null; }); return true; }   // (it's kept, and let go of)
    if (aim === 'frame' && square) { const corner = middle(square), of = about; act(() => { open = { kind: 'box', of, corner, box: boxBetween(corner, corner, size()), keys: true }; mark = null; }); return true; }
    if (about || tool !== 'select') return false;
    if (open?.kind === 'frame' || open?.kind === 'float') { end(); return true; }
    if (!square) return false;
    const corner = middle(square);
    act(() => { if (tool === 'select') open = { kind: 'frame', corner, box: boxBetween(corner, corner, size()), had: null, keys: true }; });
    return true;
  }
  function reach(square) { if ((open?.kind === 'frame' || open?.kind === 'box') && open.keys) { open.box = boxBetween(open.corner, middle(square), size()); changed('picture'); } }
  function selected() {
    if (open?.kind === 'float') return floating();
    return open?.kind === 'frame' || open?.kind === 'box' ? open.box : selection;
  }
  // What floats is put down first, like before anything else, so Undo has it back where it was seen. But it was never
  // part of the drawing there: only what floated is taken or goes, and what was under it stays.
  const wasFar = () => !!floated && (!!floated.piece || isFar(floated.by));
  const lifted = () => (wasFar() ? pieceAt(floated.piece ?? pieceOf(floated.of, view, floated.box), cornerOf(floated), size()) : pieceOf(now().source, view, selection));
  const leftBehind = () => (!wasFar() ? emptied(now().source, view, selection) : floated.piece ? floated.of : emptied(floated.of, view, floated.box));
  function empty() { act(() => { if (selection) keep(leftBehind()); }); }
  // Into the editor's own clipboard, never the system's.
  function copy(cuts = false) {
    act(() => {
      const piece = selection && lifted();
      if (selection && !piece) message = { at: 'top', key: 'nothingThere' };
      if (!piece) return;
      clipboard.piece = piece;
      if (cuts) keep(leftBehind());
    });
  }

  // ---------- a color that is being changed, a name that is being typed ----------
  // Whether the color that is open changes something: it's another one, or it was picked for two arms of which only one has it.
  const isAnother = ({ to, was, two, picked }) => to !== was || !!(two && picked);
  // picked: false when a chooser only goes back to where it began.
  function mix(to, picked = true) { if (open?.kind !== 'color' || (open.to === to && !!open.picked === picked)) return; const was = canUndo(); open.to = to; open.picked = picked; open.trial = null; if (!open.of) color = to; changed(was === canUndo() ? 'color' : undefined); }
  // The drawing with the color or the mark that is being changed, worked out from the newest step; null when nothing is different.
  function trial() {
    if (open?.kind === 'mark') return open.next === now().source ? null : open.trial?.source === open.next ? open.trial : (open.trial = { source: open.next, name: now().name });
    if (open?.kind !== 'color' || !(open.letter || open.of) || !isAnother(open)) return null;
    return (open.trial ??= { source: open.of ? tinted(now().source, view, open.of, open.to, open.which) : recolored(now().source, open.letter, open.to), name: now().name });
  }
  function typing(text) { if (open?.kind !== 'name') act(() => { open = { kind: 'name', to: text }; }); else open.to = text; }

  // ---------- everything else ----------
  function jump(to) {
    const was = now().source;
    plays = null;
    to();
    const next = now().source;
    selection = null;
    const at = view;
    // To where something changed, if that isn't what is being looked at.
    if (view === 'side' && (next.faces || (next.side === was.side && next.front !== was.front))) view = 'front';
    else if (view === 'front' && next.front === was.front && next.side !== was.side && next.side?.from === 'drawn' && was.side?.from === 'drawn') view = 'side';
    if (view !== at) aim = mark = null;
    kept(now());
  }
  // A side that was drawn is thrown away only after a yes.
  function withoutSide(does) { if (now().source.side?.from === 'drawn') question = { about: 'side', does }; else does(); }
  const DOES = {
    // (What is pasted just where it is already is no step, but it's what somebody takes back.)
    undo() { if (floated?.pasted && floated.of === now().source) selection = null; else if (history.can().undo) { const back = turned.get(now()); jump(history.undo); if (back) mirror.front = back.from; } },
    redo() { if (history.can().redo) { jump(history.redo); const again = turned.get(now()); if (again) mirror.front = again.to; } },
    look(next) { selection = aim = mark = null; view = next; },
    tool(next) { if (drawn()) take(next); else locked(); },
    // (Once somebody has switched it themselves, no Undo or Redo of an earlier step does.)
    mirror() { if (!drawn()) { locked(); return; } mirror[view] = !mirror[view]; if (view === 'front') turned = new WeakMap(); },
    tip(next) { tip = next; },
    locked,
    // Space or Enter with a tool, and a right click or a long press.
    press(square) { start(middle(square)); if (open) goOn([middle(square)]); finish(); },
    pick(square) { leaveMarks(); const got = colorAt(now().source, view, square); if (!got) return; color = got.toLowerCase(); if (tool !== 'fill') take('pencil'); },
    choose(one) { leaveMarks(); if (!hasRoom(one)) return; color = one; if (!PAINTS.includes(tool)) take('pencil'); },
    // The chooser: for a color of the drawing it changes every square with it, else it makes a new one.
    chooser(from, isNew = false) {
      leaveMarks();
      const of = now().source, was = from.toLowerCase(), used = colorsIn(of);
      if (isNew && used.length >= MOST) { message = { at: 'colors', key: 'tooMany' }; return; }
      open = { kind: 'color', letter: isNew ? null : used.find(([, one]) => one.toLowerCase() === was)?.[0] ?? null, was, to: was, before: color, trial: null };
    },
    flip(way) { if (selection) keep(flipped(now().source, view, selection, way)); },
    unselect() { selection = null; },
    // What was copied floats over the drawing until it's put down, also in another view or another drawing.
    paste() {
      const { piece } = clipboard;
      if (!piece) return;
      if (!drawn()) { locked(); return; }
      take('select');
      const [c, r] = placeFor(piece, size()), box = [c, r, c + piece.size[0] - 1, r + piece.size[1] - 1];
      if (lay(now().source, view, piece, [c, r])) open = { kind: 'float', box, by: [0, 0], held: null, piece, pasted: true, had: null };
      else message = { at: 'top', key: 'tooManyPasted' };
      selection = null;
    },
    shift(by) {
      if (!drawn()) return;
      const next = shifted(now().source, view, by);
      if (next === now().source && PARTS.some(part => drawn()[part].how === 'added')) message = { at: 'top', key: 'readyHolds' }; else keep(next);
    },
    // One line of squares more (1) or less (-1) at an edge. Before colored ones go it says how many, and asks.
    edge(edge, way) {
      if (!drawn()) return;
      const of = now().source, n = (asked?.edge === edge ? asked.n : 0) - way, cut = { [edge]: -n };
      if (!n) return;
      if (!fitsEdges(of, view, cut)) { message = { at: 'top', ...(n < 0 ? { key: 'most', vars: { n: LARGEST } } : { key: 'least', vars: { n: SMALLEST } }) }; return; }
      const next = resized(of, view, cut), lost = n > 0 ? linesLost(of, view, edge, n) : 0, gone = n > 0 ? marksCut(of, next, view) : null, does = () => keep(resized(now().source, view, cut));
      if (next === of) { message = { at: 'top', key: 'readyHolds' }; return; }
      if (lost || gone) question = { about: 'edge', edge, n, lost, cut: gone, does }; else does();
    },
    kind(next) { leaveMarks(); const changedTo = setKind(now().source, next); keep(['front', 'side'].reduce((of, one) => foundAgain(of, one), changedTo)); },
    firm(on) { const was = now(); keep(setFirm(was.source, on)); if (now() !== was) plays = { key: 'hop', about: now() }; },
    faces(on) { aim = mark = null; const does = () => { selection = null; if (on) view = 'front'; turn(!on, setFacing(now().source, on)); }; if (on) withoutSide(does); else does(); },
    side(from) {
      aim = mark = null;
      const of = now().source;
      if (from === of.side?.from) return;
      if (from !== 'drawn') { withoutSide(() => { selection = null; keep(setSide(now().source, { from })); }); return; }
      const made = madeSide();
      if (made) { selection = null; keep(setSide(of, { from: 'drawn', ...made })); } else locked();
    },
    yes() { asked?.does(); },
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
    aim(next, part = about) { if (!drawn() || !part) return; const same = aim === next && about === part; selection = mark = null; about = part; aim = same ? null : next; },
    tap: eye,
    hold(id) { if (id === null || marks().some(one => one.id === id)) mark = id; },
    ready(kind) { if (!drawn() || !about) return; aim = mark = null; const other = otherView(), stays = other && ['auto', 'painted'].includes(other[about].how) && other[about].boxes.length; keepMarks(added(now().source, view, about, kind), about); if (stays) message = { at: 'marks', key: `stay.${otherName()}.${about}` }; },
    // The color of the ready ones.
    tint() { const value = drawn()?.[about]; if (value?.how !== 'added') return; const which = armTinted(), was = colorOf(value, which ?? 0); open = { kind: 'color', letter: null, of: about, which, two: which === null && was !== colorOf(value, 1), was, to: was, before: color, trial: null }; },
    none(part = about) { if (!drawn() || !part) return; aim = mark = null; keep(without(now().source, view, part)); },
    find() { if (!drawn() || !about) return; mark = null; if (about === 'eyes') aim = 'eye'; else { aim = null; keep(lookedFor(now().source, view, about)); } },
    away(id = mark) { if (!id || !drawn()) return; keep(markGone(now().source, view, id, inPairs(id))); mark = null; },
    hat(on) { hat = !!on; if (mark === 'head') mark = null; },
  };
  const otherName = () => (view === 'front' ? 'side' : 'front'), otherView = () => viewOf(now().source, otherName());

  return {
    ...Object.fromEntries(Object.entries(DOES).map(([one, does]) => [one, (...args) => act(() => does(...args))])),
    actions: Object.keys(DOES),
    down, move: goOn, up, nudge, confirm, reach, empty, copy, mix, typing, end, settle, takeBack, leave, close,
    now, can: () => ({ undo: canUndo(), redo: history.can().redo }), drawn, size, selected, trial, madeSide,
    open: kind => (open?.kind === kind ? open : null),
    isOpen: () => !!open,
    canPaste: () => !!clipboard.piece,
    // What the grid shows: the squares of a view, with what is open in them. held: a stroke, over them.
    picture() {
      const of = (trial() ?? now()).source, shown = open?.kind !== 'float' ? of : open.piece ? lay(of, view, open.piece, cornerOf(open)) ?? of : isFar(open.by) ? move(of, view, open.box, ...open.by) : of;
      return { source: of, colors: shown.colors, art: viewOf(shown, view)?.art ?? null, ready: readyOn(of, view)?.squares ?? [], held: open?.kind === 'stroke' ? { squares: open.stroke.squares(), color: open.paint } : null };
    },
    colors: () => {
      const own = colorsIn((trial() ?? now()).source), has = new Set(own.map(([, one]) => one.toLowerCase()));
      return { own, mixed: mixed.filter(one => !has.has(one)), last, chosen: color };
    },
    // The marks there are to take hold of, [] when nothing is open: see marksOf. eyed, plays: see above.
    marks, eyed: () => eyed, plays: () => plays,
    // The color of the ready ones that are open, or null: of the arm that would get another one.
    tinting: () => { const value = drawn()?.[about]; return value?.how === 'added' ? colorOf(value, armTinted() ?? 0) : null; },
    state: () => ({ view, tool, tip, color, mirror: mirror[view], about, aim, mark: mark && marks().some(one => one.id === mark) ? mark : null, hat, question, message }),
  };
}
