// The skins somebody made for a drawing of theirs, laid into the design that was just built from it (free.js).
//
//   const { skins, notes } = skinsOn(body, source.skins, source);
//
// skins: { id: what goes into design.skins }, in the source's order. The source keeps each skin as it was colored, on the
// drawing as it was then, and here it is fitted to the body as it is now (engine/own-skin.js), always from the source.
// So what has no place today has it again as soon as the drawing is as it was, and nothing somebody colored is ever lost. What a
// skin says of something whose letter is something else by now is no part of it here (counted in ../source.js).
//
// notes: what a person should know, one for each skin that has something: { id, again, colors, why }
//   again    the keys of today's drawings that aren't the ones that were colored ("front", "arm": engine/ink.js). Each has
//            all the paint that found its place in it, and plain colors where something is new
//   colors   letters and parts of the companion ("K", "legs") that have another color than the person chose or saw, whatever the
//            drawings say: something they chose a color for that isn't there any more (also when its letter is something else
//            now), or eyes, thin arms or legs without a
//            choice that have another color in the companion now (or became one with something: that can't be told apart)
//   why      only with a skin that isn't in the design. "another": the companion looks so different now that its colors
//            would mean other things
//
// What somebody sees of a skin after each change of the drawing (../source.js), and which note there is. None means that
// the skin looks as before wherever it was colored. For all of them: whatever paint finds its place stays, in every drawing by
// itself, however much of the drawing is new (engine/made-skin.js). A new square has the plain color of the skin: the one chosen
// for its letter, else the paint most squares of that letter in front have, else its own.
//   paint, lay            what is beside the stroke keeps its paint, and the stroke has plain colors. again. Painting over the
//                         last square of a color can't be told from another color for all of it: then the paint stays, as below
//   erase                 what is left keeps its paint. again
//   fill                  the area keeps all of its paint, on its very squares: only where it isn't painted the new color
//                         shows. again
//   shift, resize         no note while nothing goes over the edge: empty edges are cut off anyway. Else as if it had been erased
//   move                  paint goes along with a part that was moved, and what it uncovers or covers is as with any stroke. again
//   flip                  a whole drawing is turned around with its paint. Of a part of one, what looks as it did keeps its paint
//                         where it is, and the rest of that part has plain colors. again
//   changeColor           what was painted or chosen stays; all other squares have the new color, in every skin. No note, or
//                         colors for eyes, thin arms and legs that have it
//   mergeColors           all paint stays on its very squares, however many have another letter now. The plain squares of the
//                         first color have the plain color of the second one. again, or colors for eyes, thin arms and legs, and
//                         where somebody had chosen one for the first
//   setPart, setKind      squares that belong to something else now have their paint there: a leg's on the body, and an arm's
//                         that was a part of the body, also when nothing else of the body is painted. What was painted over since
//                         is a new square. The paint of what is gone waits for it to come back. One leg or arm less, and the
//                         others keep theirs. again
//   setSide, setFacing    the side is another drawing: again. One drawn by hand starts as the one that was made, so its paint
//                         finds its places. One that looks to the right is the front, and has the front's paint. (A known limit: where a
//                         side that was painted by hand had the very same drawing as the front, it keeps its own paint, without
//                         a note. Somebody can also want it so.)
//   setFirm, pickMove     nothing, no note
// Only when the companion is another one altogether the skin isn't worn ("another"). Its paint waits in the source.
//
// Working one out costs some milliseconds, and a drawing is built after every stroke, more than once. So a skin on a
// body is worked out once: the same object as long as both are the same (KEPT).

import { fitSkin } from '../../engine/own-skin.js';
import { lookFor } from '../../engine/skins.js';
import { oursIn, PARTS } from '../coloring.js';
import { counted, waitingIn } from '../source.js';

const EYES = ['eye', 'white', 'iris', 'lid'];                  // parts that have no color in "colors" of a fitted skin
const KEPT = 4;                                                // how many bodies: now, before, and what somebody tries out

const bodies = new Map();                                      // a body's text -> its skins: skin -> { skin, note }
function fittedOn(body) {
  const text = JSON.stringify(body), fitted = bodies.get(text) ?? new WeakMap();
  bodies.delete(text); bodies.set(text, fitted);
  if (bodies.size > KEPT) bodies.delete(bodies.keys().next().value);
  return fitted;
}

export function skinsOn(body, all, source) {
  const fitted = fittedOn(body), skins = {}, notes = [];
  for (const one of all) {
    const its = counted(one, source);
    if (!fitted.has(its)) fitted.set(its, fit(one, its, body, waitingIn(one, source)));
    const { skin, note } = fitted.get(its);
    if (skin) skins[one.id] = skin;
    if (note) notes.push(note);
  }
  return { skins, notes };
}

// (By its body alone: that is all a drawn companion has that a skin goes by, and what it is kept by here. its: `one` as it counts
// today. The note is in the letters of the skin itself.)
function fit(one, its, body, waits) {
  const isChosen = key => Object.hasOwn(one.colors, key), { skin, again } = fitSkin(its, { body });
  const colors = skin ? [...waits.filter(isChosen), ...otherColors(its, skin, body).filter(key => key.length > 1 || isChosen(key))] : [];
  return { skin, note: again.length || colors.length || !skin ? { id: one.id, again, colors, ...(!skin && { why: 'another' }) } : null };
}

// (What a drawing shows is in `again`. These have no square in one: letters somebody chose a color for that nothing is drawn
// in any more, and parts.)
function otherColors({ colors, palette }, { colors: worn }, body) {
  const { eyes } = body, isEye = key => EYES.includes(key), alike = (a, b) => a.toLowerCase() === b.toLowerCase(), now = oursIn({ body }, body);
  const before = letter => lookFor({ body: { ...body, palette: { ...body.palette, ...palette } } }).color(letter, 0, 0, 0);
  const gone = Object.keys(colors).filter(key => (isEye(key) ? eyes.style === 'none' : !Object.hasOwn(worn, key)));
  return [...gone, ...PARTS.filter(key => {
    if (!palette[key] || Object.hasOwn(colors, key)) return false;
    // (Eyes can go by a letter, "@K" or "@~K", and have what that has in this skin. It's another one when it would have given
    // them another color then.)
    if (isEye(key) && eyes[key]?.[0] === '@') return !alike(before(eyes[key]), palette[key]);
    return now[key] ? !alike(now[key], palette[key]) : isEye(key);
  })];
}
