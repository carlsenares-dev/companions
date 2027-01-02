// The smallest editor there can be, for the tests of what every editor shares (maker/editor/hand.js, screen.js): a list of
// squares and their colors, 4 across and 2 down, that knows nothing of a companion. It has one tool of its own, "part": a
// click colors all squares of one color, wherever they are.
//
//   const { work, hand, now, rows } = createSquares({ kept, changed, release }, { blocked })
//     now()       { name, colors }, a new one for each step      rows()    its colors as letters: "R..R/BB.."
//     blocked     no square can be colored by itself
import { createHand } from '../../maker/editor/hand.js';

export const RED = '#e5484d', BLUE = '#3db4f5', GREEN = '#96d35f', WIDE = 4, HIGH = 2;
export const letter = color => ({ [RED]: 'R', [BLUE]: 'B', [GREEN]: 'G' })[color] ?? (color ? '?' : '.');

export function createSquares({ kept = () => {}, changed = () => {}, release = () => {} } = {}, { blocked = false } = {}) {
  let steps = [{ name: 'Bo', colors: [RED, null, null, RED, BLUE, BLUE, null, null] }], n = 0, mirror = false;
  const now = () => steps[n], index = ([c, r]) => (c >= 0 && r >= 0 && c < WIDE && r < HIGH ? r * WIDE + c : -1);
  function keep(next) {
    if (JSON.stringify(next) === JSON.stringify(now())) return;
    steps = [...steps.slice(0, n + 1), next]; n++;
    kept(next);
  }
  const alike = color => now().colors.flatMap((one, i) => (one === color ? [i] : [])), painted = (all, color) => ({ ...now(), colors: now().colors.map((one, i) => (all.includes(i) ? color : one)) });
  // What is seen while a color is changed, or null.
  function trial() { const { open } = hand; return open?.kind === 'color' && open.letter && hand.isAnother(open) ? (open.trial ??= painted(alike(open.was), open.to)) : null; }
  const canUndo = () => n > 0 || trial() !== null;
  const hand = createHand({
    tool: 'part', paints: ['part', 'pencil', 'fill'], color: GREEN, canUndo,
    size: () => (blocked ? null : [WIDE, HIGH]), mirrored: () => mirror, colorAt: square => now().colors[index(square)] ?? null, own: () => [...new Set((trial() ?? now()).colors)].filter(Boolean).map(color => [letter(color), color]),
    paint: (squares, color) => keep(painted(squares.map(index), color)), fill: (square, color) => keep(painted(alike(now().colors[index(square)]), color)), rename: name => keep({ ...now(), name }), recolor: ({ was, to }) => keep(painted(alike(was), to)),
    takes(place) { if (hand.tool !== 'part') return false; hand.begin({ kind: 'part', square: place.map(Math.floor) }); return true; },
    goes: { part(open, place) { open.square = place.map(Math.floor); } },
    ends: { part({ square }) { const was = now().colors[index(square)]; if (was) { hand.uses(hand.state().color); keep(painted(alike(was), hand.state().color)); } } },
  }, { changed, release });
  const go = to => { if (steps[to]) { n = to; kept(now()); } };
  const work = { ...hand.work({ ...hand.does, undo() { go(n - 1); }, redo() { go(n + 1); }, mirror() { mirror = !mirror; } }), now, trial, can: () => ({ undo: canUndo(), redo: n < steps.length - 1 }), state: () => ({ ...hand.state(), mirror }) };
  return { work, hand, now, rows: () => now().colors.map(letter).join('').replace(/^.{4}/, '$&/') };
}
