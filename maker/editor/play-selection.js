// A rectangle of squares somebody selects, moves, copies, turns over or empties, in a picture that is rows of letters
// (play-work.js). A piece keeps its letters when it's moved or copied: two letters that look alike stay two, so a black shoe
// isn't an eye afterwards. That is what it has beside the selection of a drawing of one's own (work.js), which goes by colors;
// what a press means is the same in both.
//
//   const select = createSelection({ hand, art, keep, colorOf, bring, size, clipboard, changed })
//
// hand: () => the hand (hand.js) this belongs to: it's made with goes, ends and back from here, and asks takes() first.
// art: () => the rows on the grid, or null when nothing can be selected. size: () => [columns, rows]. changed: as hand.js has it.
// keep(art, more): a step. more: what bring() gave, when a piece came along.
// colorOf(letter): the color it shows in. bring(cells): the letters of a piece that was copied, [[column, row, color, letter]] ->
//     { cells: [[column, row, letter]], ...more }, or null when there is no room for its colors.
// clipboard: { piece }: { at, size, cells }, as pieceOf in ../source.js has it, with the letter of each cell behind its color. So
//     what was copied here can be put down where somebody draws a companion, too, and the other way round.
//
// Open in the hand: "frame", a rectangle that is being drawn { corner, box, had, keys }, and "float", what is selected and lies
// over the picture until it's put down { box, by, piece, pasted, held, had, of }.
import { flip, move, paint } from '../source.js';
import { middle } from './hand.js';
import { pieceAt, placeFor } from './selection.js';
import { boxBetween, boxMoved, isInside, within } from './tools.js';

const isFar = by => by.some(v => v !== 0);

// ---------- rows of letters ----------
// (What moves and turns squares is source.js's, which takes whole drawings: here is one that has nothing but its rows.)
const NONE = { how: 'none' }, asSource = art => ({ colors: {}, front: { art, eyes: NONE, legs: NONE, arms: NONE, hanging: NONE } }), rowsOf = source => source.front.art;
const squaresOf = ([c0, r0, c1, r1]) => Array.from({ length: (c1 - c0 + 1) * (r1 - r0 + 1) }, (_, i) => [c0 + i % (c1 - c0 + 1), r0 + Math.floor(i / (c1 - c0 + 1))]);
export const moved = (art, box, by) => rowsOf(move(asSource(art), 'front', box, ...by));
export const flipped = (art, box, way) => rowsOf(flip(asSource(art), 'front', box, way));
export const emptied = (art, box) => rowsOf(paint(asSource(art), 'front', squaresOf(box), null));
// What has something in it in a box: { at: its corner, size, cells: [[column, row, letter]] counted from there }, or null.
export function pieceIn(art, box) {
  const cells = squaresOf(box).filter(([c, r]) => (art[r]?.[c] ?? '.') !== '.').map(([c, r]) => [c - box[0], r - box[1], art[r][c]]);
  return cells.length ? { at: box.slice(0, 2), size: [box[2] - box[0] + 1, box[3] - box[1] + 1], cells } : null;
}
// A piece over what is there, its corner at [column, row]. What is outside is left out.
export function laid(art, { cells }, [c0, r0]) {
  const rows = art.map(row => [...row]);
  for (const [c, r, ch] of cells) if (rows[r0 + r]?.[c0 + c] !== undefined) rows[r0 + r][c0 + c] = ch;
  return rows.map((row, r) => { const next = row.join(''); return next === art[r] ? art[r] : next; });
}

export function createSelection({ hand, art, keep, colorOf, bring, size, clipboard, changed }) {
  let selection = null;                                        // the box that is selected, while nothing of it is open

  const float = (box, more) => hand().begin({ kind: 'float', box, by: [0, 0], held: null, of: art(), ...more });
  const floating = () => { const { box, by } = hand().open; return boxMoved(box, by, size()); }, cornerOf = ({ box, by }) => [box[0] + by[0], box[1] + by[1]];
  function floatTo(by) {
    const { open } = hand(), far = within(open.box, by, size());
    if (far.join() !== open.by.join()) hand().goesOn('picture', () => { open.by = far; });
  }
  const put = ({ of, box, by, piece }) => (piece ? laid(of, piece, cornerOf({ box, by })) : isFar(by) ? moved(of, box, by) : of);

  const ends = {
    // A press beside a selection only gives it up; without one it selects the square it was on.
    frame({ box, corner, had }) { selection = box ?? (had ? null : boxBetween(corner, corner, size())); },
    float(open) { selection = boxMoved(open.box, open.by, size()); keep(put(open), open.piece?.more); },
  };
  const back = { frame({ had }) { selection = had; }, float({ had }) { selection = had; } };
  const goes = {
    frame(open, place) {
      const box = boxBetween(open.corner, place, size());
      if (box && (open.box || box[0] !== box[2] || box[1] !== box[3])) { open.box = box; changed('picture'); }
    },
    float(open, place) {
      open.held ??= { place, by: open.by };
      floatTo([0, 1].map(i => open.held.by[i] + Math.round(place[i] - open.held.place[i])));
    },
  };

  // A press with this tool. copies: what is dragged is a copy, and what is selected stays.
  function takes(place, copies) {
    if (hand().tool !== 'select' || !art()) return false;
    if (selection && isInside(place, selection)) { const piece = copies ? lifted() : null; float(selection, { piece, had: selection }); } else {
      hand().begin({ kind: 'frame', corner: place, box: null, had: selection, keys: false }); selection = null;
    }
    return true;
  }
  // What floats is taken hold of again: true. (Any other press begins something new, and puts it down first.)
  function holds(place, copies) {
    const { open } = hand();
    if (open?.kind !== 'float' || copies || !isInside(place, floating())) return false;
    open.held = { place, by: open.by };
    return true;
  }
  // Let go: true when it goes on floating until it's put down.
  function letsGo() {
    const { open } = hand();
    if (open?.kind !== 'float' || !(isFar(open.by) || open.pasted)) return false;
    open.held = null;
    return true;
  }

  function selected() {
    const { open } = hand();
    return open?.kind === 'float' ? floating() : open?.kind === 'frame' ? open.box : selection;
  }
  // The arrow keys move what is selected. False when there is nothing to move: they go from square to square then.
  function nudge([dx, dy]) {
    if (hand().tool !== 'select' || hand().open?.kind === 'frame' || !selected()) return false;
    if (hand().open?.kind !== 'float') hand().act(() => { if (selection) float(selection, { had: selection }); });
    if (hand().open?.kind !== 'float') return false;
    floatTo([hand().open.by[0] + dx, hand().open.by[1] + dy]);
    return true;
  }
  // Space or Enter with the keyboard's cursor on a square (null: it doesn't show): a rectangle begins there and ends there, and
  // what floats is put down. False when they are to do something else with that square.
  function confirm(square) {
    const { open, tool } = hand();
    if (tool !== 'select' || !art()) return false;
    if (open?.kind === 'frame' || open?.kind === 'float') { hand().end(); return true; }
    if (!square) return false;
    const corner = middle(square);
    hand().act(() => { if (hand().tool === 'select') hand().begin({ kind: 'frame', corner, box: boxBetween(corner, corner, size()), had: null, keys: true }); });
    return true;
  }
  function reach(square) { const { open } = hand(); if (open?.kind === 'frame' && open.keys) { open.box = boxBetween(open.corner, middle(square), size()); changed('picture'); } }

  // What floats is put down first, like before anything else, so Undo has it back where it was seen. But it was never part of the
  // picture there: only what floated is taken or goes, and what was under it stays.
  const wentFar = () => { const one = hand().ended?.kind === 'float' ? hand().ended : null; return one && (one.piece || isFar(one.by)) ? one : null; };
  function lifted() {
    const one = wentFar();
    if (!one) return pieceIn(art(), selection);
    const piece = one.piece ?? pieceIn(one.of, one.box);
    return piece && pieceAt(piece, cornerOf(one), size());
  }
  function leftBehind() { const one = wentFar(); return !one ? emptied(art(), selection) : one.piece ? one.of : emptied(one.of, one.box); }

  return {
    goes, ends, back, takes, holds, letsGo, nudge, confirm, reach, selected,
    // The rows with what floats over them, and the letters it brought along: { art, more }.
    shown() { const { open } = hand(); return open?.kind === 'float' ? { art: put(open), more: open.piece?.more } : { art: art() }; },
    // Whether Undo has something to take back of it.
    isMoved() { const { open } = hand(); return open?.kind === 'float' && (isFar(open.by) || !!open.pasted); },
    // Nothing is selected any more, whatever was: when another picture is shown, or with another tool.
    drop() { const was = !!selection; selection = null; return was; },
    // What was pasted just where it was copied from is no step, but it's what somebody takes back with Undo. True: that was it.
    unpasted() { const one = hand().ended; if (one?.kind !== 'float' || !one.pasted || one.of !== art()) return false; selection = null; return true; },
    canPaste: () => !!clipboard.piece,
    empty() { hand().act(() => { if (selection) keep(leftBehind()); }); },
    // Into the editor's own clipboard, never the system's.
    copy(cuts = false) {
      hand().act(() => {
        const piece = selection && lifted();
        if (selection && !piece) hand().say({ at: 'top', key: 'nothingThere' });
        if (!piece) return;
        clipboard.piece = { ...piece, cells: piece.cells.map(([c, r, ch]) => [c, r, colorOf(ch), ch]) };
        if (cuts) keep(leftBehind());
      });
    },
    // (For the actions an editor gives its hand.)
    does: {
      flip(way) { if (selection) keep(flipped(art(), selection, way)); },
      unselect() { selection = null; },
      // What was copied floats over the picture until it's put down, also in another picture.
      paste() {
        const { piece } = clipboard;
        if (!piece) return;
        if (!art()) { hand().locked(); return; }
        hand().take('select');
        selection = null;
        const got = bring(piece.cells);
        if (!got) { hand().say({ at: 'top', key: 'tooManyPasted' }); return; }
        const { cells, ...more } = got, [c, r] = placeFor(piece, size());
        float([c, r, c + piece.size[0] - 1, r + piece.size[1] - 1], { piece: { ...piece, cells, more }, pasted: true, had: null });
      },
    },
  };
}
