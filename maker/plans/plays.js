// The animations somebody drew for a drawing of theirs, laid into the design that was just built from it (free.js).
//
//   const { design, notes } = playsOn(design, source);
//
// design: the same one when nothing goes in, else a new one with "plays" and their pictures (engine/lay-plays.js). The source
// keeps each animation as it was painted, and only those that are picked for their moment are laid in, always from the
// source. So one that has no place today plays again as soon as the drawing is as it was, or something else made room.
//
// notes: what a person should know: [{ id, why }], one for each that is picked and isn't in the design, in the order below. What
// it does by itself plays in its place. why:
//   kind    a walk for one that floats, or flying for one that doesn't
//   size    its pictures are wide in odd and the drawing of its view in even, or the other way round; flying, they aren't as
//           large as that drawing (without its empty edges); or it has no such view any more
//   empty   there is too little to see in a picture, in itself, with its eyes shut or in one of its skins
//   room    the design is full: too many pictures, colors or squares, with all that is in before it
// A pick without a note that isn't played: no animation has that id, or it's one for another moment. Nobody gets that from
// maker/source.js, only a file from somewhere else can have it.
//
// They go in in this order, so of those that are too many together the same ones stay out each time: walk, fly, sleep, attack,
// then those for now and then and the dances, each in the order they were picked. All skins are in before: an animation never pushes one out, and
// each is fitted to the body without pictures (skins.js). In a skin a picture shows what "follows" says, and where a square of it is one
// of the companion as it stands, only moved, all that is painted on that one there, eyes too (engine/play-paint.js, which is told
// what the ready animations look like on this body today: engine/beginnings.js). That is written into the skin, a grid for each picture,
// so a file with many skins and many pictures is full much sooner.
//
// What the companion does by itself plays wherever one of its own can't, as if nothing was picked there. For now and then
// somebody can want just theirs: with no move picked beside them it does nothing else, as long as one of them plays. (The ready
// dances aren't picked: they are switches of the companion's settings, as with ours.)
//
// What somebody sees of an animation after each change of the drawing (../source.js). Its pictures stay as they were painted:
//   paint, fill, lay,     the pictures are as before, also when an arm is somewhere else now. The engine's eyes and painted ones
//   erase, move, flip     go on moving in them where they are found: where all of an eye is in the picture as it is on the drawing.
//                         Eyes that were painted anew stare in the old pictures
//   shift                 nothing. (Empty edges don't count.)
//   resize                nothing, as long as the drawing itself stays. One column more or less that is colored: "size", also with
//                         any other change that makes it so
//   changeColor           the pictures have the new color, too: it is one color for all that is painted in it
//   mergeColors           the pictures have the second color (see there)
//   setPart               nothing, and an eye that isn't marked any more stares. Ready arms or legs in another color have it in the
//                         pictures, too, as with changeColor
//   setKind               a walk waits while it floats, and flying while it doesn't: "kind"
//   setSide, setFacing    those seen from the side go with the drawing of the side, whoever made it: "size" when that is wide in
//                         even now and was wide in odd
//   pickMove              a move in the place of one that is played: the animation stays in the source, not picked
//
// Laying in as many pictures as there can be takes some 30 ms, and a drawing is built after every stroke, more than once. So it's
// done once for the same design with the same animations (KEPT).

import { readyPictures } from '../../engine/beginnings.js';
import { laying, wholeOf } from '../../engine/lay-plays.js';
import { isMadeId } from '../../engine/made-name.js';
import { paintPictures } from '../../engine/play-paint.js';
import { followsNow, pickedOf } from '../source.js';

const KEPT = 4;                                                // how many: now, before, and what somebody tries out

const kept = [];                                               // { text, plays, answer, painted }, the last one asked for first
export function playsOn(design, source) {
  if (!pickedOf(source).length) return { design, notes: [] };
  const { name, skins } = design, { colors } = source, { bare, known } = wholeOf(layingOn(design, source)), { laid, notes } = known.answer;
  return { design: laid ? { name, ...laid, ...(skins && { skins: paintedOn({ ...laid, skins }, known.painted, view => readyPictures(bare, view, { colors })) }) } : design, notes };
}
// Only the notes of playsOn, in pieces: for who asks which of them rest and has no time for all of it at once. It's kept like every
// answer, so a build after it lays nothing in anew.
export function* restingOn(design, source) { return pickedOf(source).length ? (yield* layingOn(design, source)).known.answer.notes : []; }
function* layingOn(design, source) {
  // (Where an animation goes doesn't depend on what is painted square by square in a skin. So coloring one lays nothing in anew.)
  const { name, ...rest } = design, { skins } = rest, bare = skins ? { ...rest, skins: Object.fromEntries(Object.entries(skins).map(([id, { ink, ...skin }]) => [id, skin])) } : rest, plays = pickedOf(source);
  const { colors } = source, follows = followsNow(source, design.body), isAlone = source.picks.idle?.length > 0 && source.picks.idle.every(isMadeId), text = JSON.stringify([bare, colors, follows, isAlone]);
  const isIt = one => one.text === text && one.plays.length === plays.length && one.plays.every((play, i) => play === plays[i]);
  const known = kept.find(isIt) ?? { text, plays, answer: yield* laidIn(bare, plays, { colors, follows, isAlone }), painted: new WeakMap() };
  // (Between two pieces others can have been asked for, also this one.)
  kept.splice(0, kept.length, known, ...kept.filter(one => !isIt(one)));
  kept.length = Math.min(kept.length, KEPT);
  return { bare, known };
}
// Its skins with their paint on the pictures too (engine/play-paint.js), each worked out once: skins.js gives the same object as long
// as a skin and the body are the same.
function paintedOn(design, painted, ready) {
  return Object.fromEntries(Object.entries(design.skins).map(([id, skin]) => {
    if (!painted.has(skin)) painted.set(skin, paintPictures(design, id, ready));
    return [id, painted.get(skin)];
  }));
}

// (Its name is no matter to anybody here, but the check wants one.) isAlone: nothing else is picked for now and then.
function* laidIn(rest, plays, { colors, follows, isAlone }) {
  const { design: { name, ...laid }, left } = yield* laying({ name: 'Unnamed', ...rest }, plays, { colors, follows });
  if (!laid.plays) return { laid: null, notes: left };
  return { laid: isAlone && laid.plays.some(({ as }) => as === 'idle') ? { ...laid, moves: { ...laid.moves, idle: [] } } : laid, notes: left };
}
