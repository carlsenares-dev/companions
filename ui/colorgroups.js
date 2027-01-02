// The colors of a design as a person sees them: its hair is one thing, its jacket another, whatever number of shades
// each is drawn in. For screens on which somebody colors a companion by clicking on it (ui/recolor.js).
//
// colorGroups(design) needs no page and no companion on screen, only the design: it stands as it does in a picture,
// without a hat or clothes, seen from the front and, where it has a drawing for that, from its sides. It gives
//   groups  [{ part, bare, letters, hidden, colors, squares }], in the order they come from its top left:
//             part      'head', 'top' (the body and the arms) or 'legs' on a player skin, else null
//             bare      whether it's bare skin there (what the import of player skins took for that), not clothes
//             letters   the letters of its palette, or "arms", "hands", "legs" and "feet" for limbs in one color ("armsR"
//                       and "handsR" where the right arm is described by itself: a group of their own if they look different)
//             hidden    letters that none of the views shows, but that go along with it (an open mouth)
//             colors    the colors of its letters, as drawn
//             squares   where it is: { front: [[column, row], …], right, left }. Reckoned from the design: beside
//                       an arm or a weapon that is turned, a picture can have another one on top. What is seen on
//                       a picture's squares only the picture can say (recolor.js: seenOn).
//   views   the views it has, ['front', 'right', 'left']
// Columns count from its middle and rows from its feet, as the engine draws it (engine/rig.js), so the row above its feet is
// -1. Its left side is only there when it has a drawing of its own or shows something that the others don't. A player skin always
// has all three, so that every one of them is seen in the same way: without a drawing of its own it's the right one mirrored.
//
// placesOn(design) says for each of these squares which one of which drawing it is: { front: Map("column,row" -> { letter, key, col,
// row }), right, left }. key: the drawing's (engine/ink.js); without one it's a limb in one color, which has no drawing.
import { ALIKE, farApart, toLab } from '../engine/color.js';
import { limbDrawings } from '../engine/drawings.js';
import { eyesApart } from '../engine/paint.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { choicesOf } from '../engine/skins.js';

const SAME = 0.04;               // two colors that don't touch are one thing when they are nearly the same (farApart)

export function colorGroups(given) {
  const design = asShown(given), choices = choicesOf(design), { colors, keep } = choices, views = viewsOf(design).map(view => ({ view, ...standing(design, view, choices) }));
  // How many squares each letter is on, in the order they come, and which letters touch, also at a corner.
  const count = new Map(), touch = new Set();
  for (const { on } of views) for (const [key, letter] of on) {
    if (!letter) continue;
    count.set(letter, (count.get(letter) || 0) + 1);
    const [c, r] = key.split(',').map(Number);
    for (const near of [[c + 1, r], [c - 1, r + 1], [c, r + 1], [c + 1, r + 1]]) { const other = on.get(near.join()); if (other) touch.add(letter + other).add(other + letter); }
  }
  const placeOf = letter => /^(?:(head|top|legs)(-skin)?#)?/.exec(choices.names.get(letter));   // ("top-skin#F0C09A": engine/paint.js)
  const one = (letter, n) => { const [, part = null, bare] = placeOf(letter); return { part, bare: !!bare, letters: [letter], hidden: [], at: toLab(colors[letter]), n }; };
  const groups = together([...count].map(([letter, n]) => one(letter, n)), (a, b) => touch.has(a + b));

  // What none of the views shows goes along with the nearest one that its design treats alike when it's colored.
  // Without one, what usually stays is in none: else a click on something else would color it.
  for (const letter of choices.names.keys()) if (!count.has(letter)) {
    const it = one(letter, 0), its = groups.filter(g => g.part === it.part && g.bare === it.bare), alike = its.filter(g => g.letters.some(other => keep.has(other) === keep.has(letter)));
    (alike.length ? alike : keep.has(letter) ? [] : its).sort((a, b) => farApart(a.at, it.at) - farApart(b.at, it.at))[0]?.hidden.push(letter);
  }

  const shows = ({ on }, g) => [...on.values()].some(letter => g.letters.includes(letter)), others = views.filter(v => v.view !== 'left');
  const shown = views.filter(v => v.view !== 'left' || isPlayer(design) || design.body.side.left || groups.some(g => shows(v, g) && !others.some(o => shows(o, g))));
  return {
    groups: groups.map(({ part, bare, letters, hidden }) => ({ part, bare, letters, hidden, colors: [...new Set(letters.map(letter => colors[letter]))],
      squares: Object.fromEntries(shown.map(({ view, on }) => [view, [...on].filter(([, letter]) => letters.includes(letter)).map(([key]) => key.split(',').map(Number))])) })),
    views: shown.map(({ view }) => view),
  };
}

// ---------- which belong together ----------
// The two nearest become one, again and again, until none are near enough: ALIKE for two that touch somewhere, else
// SAME. A group is where the middle of its squares' colors is. Never across two parts of a player skin.
function together(groups, touching) {
  for (const a of groups) a.next = new Set(groups.filter(b => a !== b && touching(a.letters[0], b.letters[0])));
  for (;;) {
    let best = null;
    groups.forEach((a, i) => groups.slice(i + 1).forEach(b => {
      if (a.part !== b.part || a.bare !== b.bare) return;
      const d = farApart(a.at, b.at);
      if (d < (a.next.has(b) ? ALIKE : SAME) && !(d >= best?.d)) best = { d, a, b };
    }));
    if (!best) return groups;
    const { a, b } = best;
    a.at = a.at.map((v, i) => (v * a.n + b.at[i] * b.n) / (a.n + b.n));
    a.n += b.n;
    a.letters.push(...b.letters);
    for (const c of b.next) { c.next.delete(b); if (c !== a) { c.next.add(a); a.next.add(c); } }
    groups.splice(groups.indexOf(b), 1);
  }
}

// ---------- where they are ----------
const isPlayer = ({ plan }) => plan === 'player';
// How a companion is drawn for this. A player skin's second layer sticks out beside its head by one square, only on the edges where
// there is some of it, so its head would be another width from every side. Here it's as wide from all of them, without what sticks
// out (that goes along with the squares it's beside: engine/paint-squares.js).
const plain = new WeakMap();
export function asShown(design) {
  if (!isPlayer(design)) return design;
  if (!plain.has(design)) {
    const { behind, side: { behind: ofSide, left, ...side }, ...body } = design.body, { behind: ofLeft, ...ofIt } = left ?? {};
    plain.set(design, { ...design, body: { ...body, side: { ...side, ...(left && { left: ofIt }) } } });
  }
  return plain.get(design);
}
const viewsOf = ({ body, plan }) => ['front', ...(body.side?.art ? ['right', ...(plan === 'player' || body.side.left || body.arms?.right ? ['left'] : [])] : [])];
// It stands, its arms at its sides, and nothing about it moves (pace 0).
const REST = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0, outfit: { head: 'none', body: 'none' } };

// What is on each square: { on: Map("column,row" -> its letter, or null for what can't be chosen) }, row by row, and `inks`, what lies on
// that square of its drawing (as its paint: engine/ink.js).
function standing(design, view, { colors, names, main }) {
  const shape = shapesOf(design)[view === 'front' ? 'normal' : 'side'], pose = { ...REST, ...shape, eyeColors: eyesApart(design.body), view: view === 'front' ? 'front' : 'side', face: view === 'left' ? -1 : 1 };
  const rig = buildCompanion(design, pose, 0), on = new Map(), inks = new Map();
  const put = (c, r, tag, ink) => {
    const name = tag[0] === '@' ? tag.replace(/^@[~^_+]?/, '') : null, letter = name === 'main' ? main : name;
    if (/^#.{6}00$/.test(colors[letter])) return;         // (one that can't be seen covers nothing)
    on.set(`${c},${r}`, names.has(letter) ? letter : null);
    inks.set(`${c},${r}`, ink);
  };
  for (const { px, limb } of rig.layers || [{ px: rig.px }]) {
    for (const [c, r, tag, ink] of px || []) put(c, r, tag, ink);
    for (const [c, r, tag, ink] of limb?.px || []) turned(limb, c, r, (x, y) => put(x, y, tag, ink));
  }
  const places = [...on].map(([key, letter]) => [...key.split(',').map(Number), key, letter]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { on: new Map(places.map(([, , key, letter]) => [key, letter])), inks };
}
// Each square of its drawings has its own address where its paint would be, and the rig hands that on.
export function placesOn(given) {
  const design = asShown(given), { body } = design, drawings = {}, choices = choicesOf(design), add = (key, rows) => { if (rows) drawings[key] = rows.map((row, r) => Array.from(row, (_, c) => ({ key, col: c, row: r }))); };
  for (const [view, its] of [['front', body], ['side', body.side], ['left', body.side?.left]]) for (const look of new Set(['', ...body.cycle?.variants ?? []])) add(look ? `${view}.${look}` : view, (look ? its?.variants?.[look] : its)?.art);
  for (const [key, rows] of limbDrawings(body)) add(key, rows);
  const addressed = { ...design, body: { ...body, ink: { colors: {}, drawings } } };
  return Object.fromEntries(viewsOf(design).map(view => {
    const { on, inks } = standing(addressed, view, choices);
    return [view, new Map([...on].filter(([, letter]) => letter).map(([at, letter]) => [at, { letter, ...(inks.get(at)?.key && inks.get(at)) }]))];
  }));
}
// One square of a limb, turned with it around its joint (companion.js: drawLimb): the squares whose middle is in it.
function turned({ pivot: [px, py], angle, ox, oy }, c, r, put) {
  const cos = Math.cos(angle), sin = Math.sin(angle), mx = ox + c + 0.5, my = oy + r + 0.5, x = px + mx * cos - my * sin, y = py + mx * sin + my * cos;
  for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) for (let col = Math.floor(x) - 1; col <= Math.floor(x) + 1; col++) {
    const dx = col + 0.5 - x, dy = row + 0.5 - y;
    if (Math.max(Math.abs(dx * cos + dy * sin), Math.abs(dy * cos - dx * sin)) <= 0.5 + 1e-6) put(col, row);
  }
}
