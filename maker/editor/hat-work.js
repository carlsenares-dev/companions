// The work of a hat's editor (hat-editor.js), without a page: the hat somebody colors, what is in the hand (hand.js), and every action.
//
//   const work = createHatWork({ hat, draft, id, called, behind }, { kept, changed, release })
//
// hat: a kept one to go on with, draft: a state of one (`about`, below) that was left. id: for a new one. called(start): what a new one is called as long as nobody gave it a name, by the
//     hat it was begun with (STARTS in hat-starts.js; null: none yet). behind(square): the color of whoever wears it there, or null.
// kept(about), changed(what), release(): there is a new step, something else is to be shown, the grid's pointer is to be let go.
//
// about: one state of it, { name, isNamed, start, art, colors }, the same object as long as nothing is different. start: the hat it was begun
// with, null as long as none is. art: its rows from the top down, as wide and as high as the grid, a letter of `colors` or '.' each.
//
// A hat, as the engine takes it and as it's kept: { id, name, colors: { a: '#…' }, rows }, its rows from the lowest one up, without the
// empty ones over it, and with as many empty columns taken off on one side as on the other: its middle is that of its rows, and it sits
// with that on the middle of a head. So where it sits on the grid is where it sits on everybody. (Only one far to the side goes towards a head
// that is too narrow for it: hat-pictures.js.)
import { cleanName, newMadeId } from '../../engine/made-file.js';
import { createHistory } from '../source.js';
import { createHand } from './hand.js';
import { STARTS } from './hat-starts.js';
import { mirrorColumn } from './tools.js';

export const COLUMNS = 16, ROWS = 12;
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', NONE = '.';
const RED = '#e5484d';                                         // the color in the hand where there is none yet
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Rows of any size as the grid has them: the lowest at the bottom, the middle in the middle. (One of an odd width has a column in its
// middle, and a grid with one.)
function onGrid(rows) {
  const own = Math.max(0, ...rows.map(row => row.length)), wide = Math.max(COLUMNS + own % 2, own), left = NONE.repeat((wide - own) / 2);
  return [...Array(Math.max(0, ROWS - rows.length)).fill(NONE.repeat(wide)), ...rows.map(row => left + row + left)];
}
const isIn = (art, r) => /[^.]/.test(art[r]);
// The rows something is in, [first, last], and the columns; null when there is nothing.
function boxOf(art) {
  const rows = art.flatMap((_, r) => (isIn(art, r) ? [r] : []));
  if (!rows.length) return null;
  const columns = [...art[0]].flatMap((_, c) => (rows.some(r => art[r][c] !== NONE) ? [c] : []));
  return { top: rows[0], bottom: rows.at(-1), left: columns[0], right: columns.at(-1) };
}
// How many empty rows are between it and the head.
export const aboveBy = art => { const box = boxOf(art); return box ? art.length - 1 - box.bottom : 0; };

// What the engine wears and what is kept, or null without a single color.
export function hatOf({ name, art, colors }, id) {
  const box = boxOf(art);
  if (!box) return null;
  const spare = Math.min(box.left, art[0].length - 1 - box.right), rows = art.slice(box.top).map(row => row.slice(spare, row.length - spare)).reverse();
  return { id, name, colors: { ...colors }, rows };
}
export const startHat = ({ colors, art }, id, name) => hatOf({ name, art: onGrid(art), colors }, id);

export function createHatWork({ hat = null, draft = null, id = newMadeId(), called = () => 'Hat', behind = () => null } = {}, { kept, changed, release }) {
  const steps = createHistory(draft ?? (hat ? { name: hat.name, isNamed: true, start: 'kept', art: onGrid([...hat.rows].reverse()), colors: { ...hat.colors } }
    : { name: called(null), isNamed: false, start: null, art: onGrid([]), colors: {} }));
  const now = steps.now;
  let mirror = !hat && !draft, wasSaid = false;                          // wasSaid: whether somebody said themselves if both halves are colored

  function keep(next) {
    if (steps.push(next) === next) kept(next);
  }
  function go(way) { if (steps.can()[way]) { steps[way](); kept(now()); } }
  // Another art, with only the colors that are in it.
  function redrawn(art, colors = now().colors) {
    if (art.every((row, r) => row === now().art[r])) return;
    const has = new Set(art.join(''));
    keep({ ...now(), art, colors: Object.fromEntries(Object.entries(colors).filter(([letter]) => has.has(letter))) });
  }
  const letterOf = color => Object.entries(now().colors).find(([, one]) => one.toLowerCase() === color.toLowerCase())?.[0];
  const at = ([c, r]) => now().art[r]?.[c] ?? null;

  function paint(squares, color) {
    const { art, colors } = now(), letter = color === null ? NONE : letterOf(color) ?? [...LETTERS].find(one => !colors[one]), rows = art.map(row => [...row]);
    for (const [c, r] of squares) if (rows[r]?.[c]) rows[r][c] = letter;
    redrawn(rows.map(row => row.join('')), color === null ? colors : { ...colors, [letter]: color });
  }
  function fill(square, color) {
    const wide = now().art[0].length, area = new Map();
    for (const start of mirror ? [square, [mirrorColumn(square[0], wide), square[1]]] : [square]) {
      const from = at(start), found = [start];
      for (const [c, r] of found) {
        if (area.has(`${c} ${r}`) || at([c, r]) !== from) continue;
        area.set(`${c} ${r}`, [c, r]);
        for (const [dc, dr] of BESIDE) found.push([c + dc, r + dr]);
      }
    }
    paint([...area.values()], color);
  }
  const withColor = (letter, color) => ({ ...now(), colors: { ...now().colors, [letter]: color } });
  // What is seen while a color is changed, or null: like now(), but nothing of it is kept.
  function trial() {
    const { open } = hand;
    if (open?.kind !== 'color' || !open.letter || !hand.isAnother(open)) return null;
    return (open.trial ??= withColor(open.letter, open.to));
  }

  const hand = createHand({
    tool: 'pencil', paints: ['pencil', 'fill'], color: Object.values(now().colors)[0] ?? RED, size: () => [now().art[0].length, now().art.length], mirrored: () => mirror,
    colorAt: square => now().colors[at(square)] ?? behind(square), hasRoom: color => !!letterOf(color) || Object.keys(now().colors).length < LETTERS.length,
    own: () => Object.entries((trial() ?? now()).colors), paint, fill, recolor: ({ letter, to }) => keep(withColor(letter, to)),
    rename(text) { const name = cleanName(text); if (name && name !== now().name) keep({ ...now(), name, isNamed: true }); },
    canUndo: () => steps.can().undo || trial() !== null,
  }, { changed, release });

  const work = hand.work({
    ...hand.does,
    undo() { go('undo'); }, redo() { go('redo'); }, mirror() { mirror = !mirror; wasSaid = true; },
    // One of STARTS, by its key: it's the hat then, whatever was there before.
    begin(key) {
      const { art, colors, mirrored } = STARTS.find(one => one.key === key), next = onGrid(art), { isNamed, name, start, art: before, colors: had } = now();
      if (!wasSaid) mirror = mirrored;
      if (hand.tool !== 'pencil') hand.does.tool('pencil');
      hand.does.choose(Object.values(colors)[0] ?? RED);
      if (start === key && String(before) === String(next) && JSON.stringify(had) === JSON.stringify(colors)) return;
      keep({ name: isNamed ? name : called(key), isNamed, start: key, art: next, colors: { ...colors } });
    },
    // One of its colors, by its letter: it's in the hand, and open to be changed.
    change(letter) { const color = now().colors[letter]; hand.does.choose(color); hand.change(color, { letter }); },
    // Down onto the head.
    lower() { const { art } = now(), by = aboveBy(art); redrawn(art.map((_, r) => art[r - by] ?? NONE.repeat(art[0].length))); },
  });
  return {
    ...work, id, now, trial,
    can: () => ({ ...steps.can(), undo: steps.can().undo || trial() !== null }),
    state: () => ({ ...hand.state(), mirror }),
    // Its colors, each with its letter.
    own: () => Object.entries((trial() ?? now()).colors),
  };
}
