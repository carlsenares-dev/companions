// An app's icon becomes a companion: up to three different characters to pick from, each a drawing in the pixel editor
// (a source, engine/made-source.js) that a person can go on painting. Pure: pixels in, plain data out, nothing from Node or
// the browser, so it runs in a worker.
//
// Keep the source that was picked, and don't make it again from the icon: it can come out another way. Nothing here is left to
// chance, but a system can give an icon's pixels a step off after an update or on another screen, another browser can round
// another way, and a later version of this can draw it another way.
//
//   const { characters, problem } = appIconCharacters(picture, { name: 'Notes', category: 'productivity' });
//   if (problem) ...                                  // "broken" (no picture), "empty" (nothing to see on it) or "failed" (there
//                                                     // is something, but no character came of it: a fault in here)
//   for (const { way, build, source } of characters) ...      // the first is the one the rules think best
//
// picture: { width, height, data }, data four bytes a pixel (red, green, blue, opacity), as in a canvas's ImageData: the
// icon as the system shows it, best 256 pixels a side or more. name: the app's own, as its file or its product is called
// ("Chess"), not the one translated for the system's language ("Schach"): for what no rule can know (hints.js) and so that
// chance is the same each time. category: what the app says it is, for its moves (moves.js). avoid: the builds of the
// app before it in a list, so neighbors differ where they can: a creature takes another build, and the sign or the tile as
// the body, which has only one, comes behind another character that is about as clear. failed(error): is told of every fault
// in here, also where the other ways still gave a character: without it nobody hears of one.
//
// The three ways (characters.js): the sign itself as the body; a small creature with the sign on its front, or the sign in
// another build; a creature of the icon's colors alone, the tile where the tile is the character, or a letter where the
// sign is one. Each has ready eyes, and ready legs and arms where it has any, as the editor offers them, and `build`
// (maker/plans/free.js) makes its design.
import { PAINT_LETTERS } from '../../engine/made-source.js';
import { build } from '../plans/free.js';
import { cleanSource, emptySource, pickMove, setPart } from '../source.js';
import { charactersFrom } from './characters.js';
import { HINTS } from './hints.js';
import { lookAt } from './look.js';
import { movesFor } from './moves.js';

const NONE = { how: 'none' };
const isPicture = p => typeof p === 'object' && p !== null && Number.isInteger(p.width) && Number.isInteger(p.height) && p.width > 0 && p.height > 0 && p.width <= 4096 && p.height <= 4096
  && (p.data instanceof Uint8ClampedArray || p.data instanceof Uint8Array) && p.data.length >= p.width * p.height * 4;

// A drawing as a source: its squares in the letters a source paints with, its eyes, legs and arms as ready ones.
function sourceOf({ art, palette, eyes, legs, arms }, moves) {
  const letters = Object.keys(palette); if (letters.length > PAINT_LETTERS.length) return null;
  const to = new Map(letters.map((ch, k) => [ch, PAINT_LETTERS[k]])), colors = Object.fromEntries(letters.map(ch => [to.get(ch), palette[ch]]));
  const kind = legs.cols ? 'legs' : legs.length > 0 ? 'floats' : 'noLegs', empty = emptySource(kind, art[0].length, art.length);
  let source = cleanSource({ ...empty, colors, front: { ...empty.front, art: art.map(row => [...row].map(ch => to.get(ch) ?? '.').join('')), eyes: NONE, legs: NONE, arms: NONE, hanging: NONE } });
  if (!source) return null;
  source = setPart(source, 'front', 'eyes', { how: 'added', ...eyes });
  if (legs.cols) source = setPart(source, 'front', 'legs', { how: 'added', ...legs });
  if (arms.style !== 'none') source = setPart(source, 'front', 'arms', { how: 'added', ...arms });
  for (const [as, names] of Object.entries(moves)) source = pickMove(source, as, names);
  return source;
}

// The source as it builds without a problem and without a note: a move its category picked that this body can't do (a sword
// without arms) is taken out again. Null when it still doesn't, and when it has no eyes (setPart takes none that a design can't have).
function builds(source, name) {
  if (source?.front.eyes.how !== 'added') return null;
  let made = build(source, { name });
  for (const note of made.notes ?? []) {
    const as = note.startsWith('pick-') ? note.slice(5) : null, picked = as && source.picks[as]; if (!picked) continue;
    const kept = Array.isArray(picked) ? picked.filter(move => made.design.moves?.[as]?.includes(move)) : null;
    source = pickMove(source, as, kept?.length ? kept : null);
  }
  if (made.notes?.length) made = build(source, { name });
  return made.design && !made.problem && !made.notes?.length ? source : null;
}

export function appIconCharacters(picture, options) {
  if (!isPicture(picture)) return { problem: 'broken', characters: [] };
  const { name, category, avoid, failed: told } = typeof options === 'object' && options !== null ? options : {}, failed = error => { if (typeof told === 'function') told(error); };
  const app = typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : 'App', known = app.toLowerCase().replace(/^microsoft /, ''), hint = Object.hasOwn(HINTS, known) ? HINTS[known] : {};
  const moves = movesFor(typeof category === 'string' ? category : null), others = Array.isArray(avoid) ? avoid.filter(one => typeof one === 'string') : [], characters = [];
  let found;
  try { const seen = lookAt(picture); if (!seen) return { problem: 'empty', characters }; found = charactersFrom(seen, { name: app, hint, avoid: others, failed }); } catch (error) { failed(error); return { problem: 'failed', characters }; }
  for (const { way, build: shape, clear, drawing } of found) {
    if (characters.length === 3) break;
    let source = null;
    try { source = builds(sourceOf(drawing, moves), app); } catch (error) { failed(error); }
    if (source) characters.push({ way, build: shape, clear: Math.round(clear * 100) / 100, source });
  }
  return characters.length ? { characters } : { problem: 'failed', characters };
}
