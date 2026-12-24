// The drawings of a body by their keys (ink.js says which there are), for whoever looks one up: the editor, what checks a
// file, and the moves that draw a companion's squares themselves. What draws every companion needs none of it, so the
// website's script goes without.
//
// Pure: nothing from the browser, and nothing it reads is changed.
import { inkAt } from './ink.js';
import { evilLook } from './skins.js';

// The keys with a number, and how many there can be of each (as many as design-check.js lets in).
export const NUMBERED = new Map([['leg', 12], ['legSide', 12], ['behind', 4], ['sideBehind', 4], ['leftBehind', 4], ['hanging', 8], ['sideHanging', 8]]);
// Those of them that a look can have of its own, with its name before the number. (No look's name has a dot in it.)
export const OF_A_LOOK = new Set(['behind', 'sideBehind', 'leftBehind']);

// What is drawn beside a body, by its keys: [[key, rows], ...].
export function limbDrawings(body) {
  const { arms, legs, side, hanging } = body;
  const out = [], left = side?.left, add = (key, rows) => { if (rows?.length) out.push([key, rows]); };
  const all = (word, list, name = word) => list?.slice(0, NUMBERED.get(word)).forEach((rows, i) => add(`${name}.${i}`, rows));
  const leg = (word, art) => (Array.isArray(art?.[0]) ? all(word, art) : add(word, art));
  add('arm', arms?.art); add('armR', arms?.artR); add('armSide', arms?.sideArt); add('leftArm', left?.arm);
  leg('leg', legs?.art); leg('legSide', legs?.sideArt); add('leftLeg', left?.leg);
  if (side?.tail) {
    // (A look can draw anew what there is of the tail. It has none of its own: tailLimb in rig.js.)
    const { art, tip } = side.tail;
    add('tail', art); add('tailTip', tip?.art);
    for (const [word, view] of [['tail', side], ['leftTail', left]]) for (const [look, { tail: own }] of Object.entries(view?.variants ?? {})) {
      add(`${word}.${look}`, own?.art);
      if (tip) add(`${word}Tip.${look}`, own?.tip?.art);
    }
  }
  const rowsOf = list => list?.map(([, , rows]) => rows);
  for (const [word, view] of [['behind', body], ['sideBehind', side], ['leftBehind', left]]) {
    all(word, rowsOf(view?.behind));
    for (const [look, { behind: own }] of Object.entries(view?.variants ?? {})) all(word, rowsOf(own), `${word}.${look}`);
  }
  for (const [word, view] of [['hanging', hanging], ['sideHanging', side?.hanging]]) all(word, view?.parts?.map(({ art }) => art));
  return out;
}

// The drawing of a body with that key, or undefined.
export function drawingOf(body, key) {
  const [, view, look, size] = /^(front|side|left)(?:\.([^.@]+)|@(\d+x\d+))?$/.exec(key) || [];
  if (!view) return limbDrawings(body).find(([name]) => name === key)?.[1];
  const of = view === 'front' ? body : view === 'side' ? body.side : body.side?.left;
  return (look ? of?.variants?.[look] : size ? of?.sized?.[size] : of)?.art;
}

// The color one square of its drawings has now, with what a person painted on it, for a move that draws squares
// itself: [col, row] of the drawing with that key ("front", "side.sit": ink.js). Null where nothing is drawn. (A move
// that hands its squares to blit gives them their paint instead: inkAt.)
export function squareColor(me, key, col, row, now) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look, { body } = look.design || me.design, ch = drawingOf(body, key)?.[row]?.[col];
  return !ch || ch === '.' ? null : look.color('@' + ch, col, row, now, inkAt(body, key, col, row));
}
