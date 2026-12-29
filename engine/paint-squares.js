// Single squares a person chose to take a picked color, or to stay as they are, over what they chose for its colors (paint.js):
// "squares" in the setting `paint`,
//   { "front": "17x14:####.$…", "arm": "3x6:…" }
// for each drawing with some of them, by its key (ink.js), a grid as large as it: "+" takes the color, "-" stays, "." goes
// by its letter as all of them do without this. They lie on the drawing it stands in; its looks, its sizes and the steps
// of its idle animation have them where that square is there (carry.js). An app that is older than this doesn't know them:
// it colors by the letters alone and leaves them in its storage (settings.js).
//
// All that is saved for a companion has to fit into 16 KB (runtime/storage.js), so a grid is written short: how wide and how high
// it is, and its squares row by row up to the last one that isn't ".", four of them to a character.
//
//   packed(rows)                                         a grid, ["......", ".++-..", …], as it's written
//   unpacked(text)                                       and back
//   inSquares(design, look, squares, { takes, stays })   the look with them: look has the choice by letters, `takes` all of its
//                                                        colors in that skin, `stays` none
//   marksOn(body, squares, key)                          the grid of one drawing as rows, or null. (That of a limb is as large as
//                                                        that was then: it can have grown since.)
//
// The rig hands on what lies on a square of a drawing as its fourth value (ink.js). Here that says which look the square is
// colored by, along with the paint that is there anyway (a player skin's). So it's in every pose, on every side and in
// everything that draws the companion.
import { carry, carryAll, sameOutline } from './carry.js';

// Four squares are one of 81 characters, from "#" to "t" without the backslash (two of them in the storage). settings.js knows these, too.
const MARKS = '.+-', FIRST = 35, BACKSLASH = 92;
const letterOf = four => { const code = parseInt(four, 3) + FIRST; return String.fromCharCode(code < BACKSLASH ? code : code + 1); };
const fourOf = letter => { const code = letter.charCodeAt(0); return (code - FIRST - (code > BACKSLASH ? 1 : 0)).toString(3).padStart(4, '0'); };
export function packed(rows) {
  const marks = rows.join('').replace(/\.+$/, '').replace(/./g, mark => MARKS.indexOf(mark));
  return `${rows[0].length}x${rows.length}:${marks.padEnd(Math.ceil(marks.length / 4) * 4, '0').replace(/.{4}/g, letterOf)}`;
}
export function unpacked(text) {
  const [size, letters] = text.split(/:(.*)/), [w, h] = size.split('x').map(Number);
  const marks = Array.from(letters, fourOf).join('').replace(/./g, digit => MARKS[digit]).padEnd(w * h, '.');
  return Array.from({ length: h }, (_, r) => marks.slice(r * w, (r + 1) * w));
}

const VIEWS = { front: body => body, side: body => body.side, left: body => body.side?.left };
const EMPTY = '.', BEHIND = { front: 'behind', side: 'sideBehind', left: 'leftBehind' };
// The mark with what is painted there: one object for each, however many squares have it.
const kinds = new Map();
function kindOf(mark, ink) {
  const key = mark + (ink ?? '');
  if (!kinds.has(key)) kinds.set(key, Object.freeze({ on: mark === '+', ink }));
  return kinds.get(key);
}
// (The paint is as large as the drawing is now, the marks of a limb as it was then.)
const over = (marks, inks) => (inks ?? marks).map((row, r) => Array.from(row, (_, c) => {
  const mark = marks[r]?.[c] ?? EMPTY, ink = inks?.[r]?.[c];
  return mark === EMPTY ? ink ?? EMPTY : kindOf(mark, ink);
}));

// The view and the look a drawing's key names, or null for one beside the body.
const partsOf = key => { const [, view, look = ''] = /^(front|side|left)(?:\.(.+))?$/.exec(key) ?? []; return view ? { view, look } : null; };
const artOf = (body, { view, look }) => { const of = VIEWS[view](body); return (look ? of?.variants?.[look] : of)?.art; };
const isOn = (marks, art) => art?.length === marks.length && marks.every((row, r) => row.length === art[r].length);
// (A drawing that is another size than it was then has none: they would lie on something else.)
export function marksOn(body, squares, key) {
  const marks = squares?.[key] ? unpacked(squares[key]) : null, its = partsOf(key);
  return marks && (!its || isOn(marks, artOf(body, its))) ? marks : null;
}

// The marks of one drawing on another one of that view, worked out when it's drawn for the first time and kept until others are
// chosen. Between two steps of the idle animation, or for another size, none may come and go.
const brought = new WeakMap();
function bring(body, marks, from, to, always) {
  if (sameOutline(from, to)) return marks;
  if (!brought.has(body)) brought.set(body, new Map());
  const kept = brought.get(body), said = marks.join('/'), last = kept.get(to);
  if (last?.said === said && last.from === from) return last.marks;
  let on = null;
  try { on = (always ? carryAll : carry)(from, marks, to).ink; } catch { /* (larger than carry.js goes) */ }
  kept.set(to, { said, from, marks: on });
  return on;
}

export function inSquares(design, look, squares, { takes, stays }) {
  const worn = look.design || design, { body } = worn, inks = body.ink?.drawings ?? {}, drawings = { ...inks }, steps = new Set(body.cycle?.variants);
  const later = (key, marks) => Object.defineProperty(drawings, key, { enumerable: true, configurable: true, get() {
    const on = marks(), value = on ? over(on, inks[key]) : inks[key];
    Object.defineProperty(drawings, key, { value });
    return value;
  } });
  const views = new Set(), isPlayer = design.plan === 'player';
  for (const key of Object.keys(squares)) {
    const marks = marksOn(body, squares, key), its = partsOf(key);
    if (!marks || views.has(its?.view)) continue;
    later(key, () => marks);
    if (!its) continue;
    // (One drawing for each view: the one it stands in, which can be the first step of its idle animation.)
    views.add(its.view);
    const of = VIEWS[its.view](body), from = artOf(body, its), isStep = name => steps.has(name) && steps.has(its.look);
    const others = [['', of.art], ...Object.entries(of.variants ?? {}).map(([name, { art }]) => [name, art])];
    for (const [name, art] of others) if (art && name !== its.look) later(name ? `${its.view}.${name}` : its.view, () => bring(body, marks, from, art, isStep(name)));
    for (const [size, { art }] of Object.entries(of.sized ?? {})) if (art) later(`${its.view}@${size}`, () => bring(body, marks, from, art, true));
    // What sticks out around a player skin's head goes along with the square of it that it's beside.
    if (isPlayer) (of.behind ?? []).forEach(([c0, r0, rows], i) => later(`${BEHIND[its.view]}.${i}`, () => rows.map((row, r) => Array.from(row, (_, c) => {
      const line = marks[Math.min(Math.max(r0 + r, 0), marks.length - 1)];
      return line[Math.min(Math.max(c0 + c, 0), line.length - 1)];
    }))));
  }
  const color = (tag, c, r, now, ink) => (ink?.on === undefined ? look.color(tag, c, r, now, ink) : (ink.on ? takes : stays).color(tag, c, r, now, ink.ink));
  return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(look),
    ...Object.getOwnPropertyDescriptors({ color, steady: look.steady && takes.steady && stays.steady ? color : null, design: { ...worn, body: { ...body, ink: { colors: {}, ...body.ink, drawings } } } }) });
}
