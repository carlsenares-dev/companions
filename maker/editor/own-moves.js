// The animations somebody drew for their companion, as the tab "Animations" has them, without a page: which stand in which row,
// which are on, and why one that is on isn't played. The source has them and what is picked; nothing about them is kept
// here. The ready moves of the same rows: moves.js. How it all looks: own-rows.js.
//
//   ownMoves(source, made)       { rows: { walk: [OWN], ... }, gone: [OWN], isFull }
//                                rows: those of each moment the companion has, in the order they were made. gone: those for a moment that
//                                its kind of body has no more. isFull: there are as many as there can be
//   ownPicked(source, id)        a click on one → { source, key, full }, like picked() in moves.js: where only one can be on it takes
//                                the place of what was; for now and then and to dance it joins the others, or leaves them
//   nextName(source, nameOf)     the first of nameOf(1), nameOf(2) ... that none of them has yet
//   shownColors(source, design)  letter -> the color it shows in now, in the pictures of all of them. That's the one of what it follows:
//                                ready arms and legs get another color without any letter of the source getting it
//
// made: what the build step made of the source (../plans/free.js), null while that isn't there: then what is picked counts as played.
// design: the one in that, or null: then each letter has the color of its own.
// OWN: { id, play, on, plays, why }
//   on        picked for its moment          plays: it's what the companion does then
//   why       why it isn't played although it's on: "size", "empty" or "room" (../plans/plays.js); of those that are gone "walk" or
//             "fly", what this kind of body doesn't do. Else null
import { limbColors } from '../../engine/arms.js';
import { cleanName } from '../../engine/made-name.js';
import { PLAYED } from '../../engine/made-source.js';
import { isSwitched } from '../../engine/play-moments.js';
import { MOST, followsNow, pickedOf, pickPlay } from '../source.js';
import { keyOf, placesOf } from './moves.js';

export function ownMoves(source, made) {
  const { plays = [], kind } = source, places = placesOf(kind, made?.design).filter(as => PLAYED.includes(as)), picked = new Set(pickedOf(source));
  const inDesign = made?.design ? new Set(made.design.plays?.map(({ id }) => id)) : null, notes = new Map(made?.plays?.map(({ id, why }) => [id, why]));
  const one = play => {
    const { id, as } = play;
    if (!places.includes(as)) return { id, play, on: false, plays: false, why: as };
    const on = picked.has(play), why = as === 'travel' && kind === 'floats' ? 'kind' : (on && notes.get(id)) || null;
    return { id, play, on, plays: on && !why && (inDesign?.has(id) ?? true), why };
  };
  const all = plays.map(one);
  return { rows: Object.fromEntries(places.map(as => [as, all.filter(({ play }) => play.as === as)])), gone: all.filter(({ play }) => !places.includes(play.as)), isFull: plays.length >= MOST.plays };
}

export function ownPicked(source, id) {
  const play = source.plays?.find(one => one.id === id), same = { source, key: null, full: false };
  if (!play || !placesOf(source.kind).includes(play.as) || (play.as === 'travel' && source.kind === 'floats' && !pickedOf(source).includes(play))) return same;
  const { as } = play, isOn = pickedOf(source).includes(play);
  if (isOn && isSwitched(as)) return { ...same, source: pickPlay(source, id, false) };
  const next = pickPlay(source, id);
  return next === source && !isOn ? { ...same, full: true } : { source: next, key: keyOf(as, id), full: false };
}

// (The source's own colors when none is different, so whoever draws them sees that nothing is.)
export function shownColors(source, design) {
  const { colors } = source, named = design && { ...design.body.palette, ...limbColors(design.body) };
  const others = !design ? [] : Object.entries(followsNow(source, design.body)).filter(([ch, to]) => named[to] && named[to] !== colors[ch]).map(([ch, to]) => [ch, named[to]]);
  return others.length ? { ...colors, ...Object.fromEntries(others) } : colors;
}

export function nextName({ plays = [] }, nameOf) {
  const names = new Set(plays.map(({ name }) => name));
  let name = '';
  for (let n = 1; n <= plays.length + 1; n++) { name = cleanName(nameOf(n)); if (!names.has(name)) break; }
  return name;
}
