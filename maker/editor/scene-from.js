// From an ordinary animation of a companion (engine/own-file.js) to one that can have things in it (engine/scene-file.js), and back where that's possible. So
// one becomes a scene the moment something is put into it, and one that has nothing in it any more is kept as it always was.
//
//   animation    { play, colors, follows, on }, as result() of play-work.js gives it. on can be missing (a companion that somebody made): then it's worked out
//
//   sceneOf(animation, design)          the same pictures at the same times, "there and back" written out. What shows at any moment of a round is the same to
//                                       the square; only at the very end a scene stays on its last picture. null for one that isn't for now and then
//                                       (a walk goes by how far it gets, and a hit needs somebody), and for one that is more than a scene can have: 33 colors
//   copyOf(animation, design, id)       { scene, isNew }: the same for any, for now and then. isNew: it's another one, made of its drawings, and the old one
//                                       stays as it is. null: as above
//   animationOf(scene, design)          the ordinary form, or null: it stays a scene. Only when it can be read as one, and is the very same scene again
//                                       when it's turned back. (Whatever keeps it from that, what comes out then would be something else.)
import { asDrawing } from '../../engine/block.js';
import { numbered } from '../../engine/beginnings.js';
import { layPlays } from '../../engine/lay-plays.js';
import { cleanName, inOrder, isMadeId, newMadeId } from '../../engine/made-name.js';
import { LARGEST, same } from '../../engine/made-source.js';
import { cleanAnimation, cleanPlay } from '../../engine/own-file.js';
import { sceneParts, writeScene } from '../../engine/scene-file.js';
import { createFigurePictures, only } from './figure-pictures.js';
import { viewIn } from './scene-acts.js';

const UNNAMED = 'My animation';                                // (as an ordinary one that nobody has named)
const thereAndBack = (list, back) => (back ? [...list, ...list.slice(1, -1).reverse()] : list);

const isRead = (scene, design) => !!sceneParts(JSON.parse(writeScene({ for: design.id ?? scene.id, scene })));

export function sceneOf({ play, colors, follows = {}, on = null }, design) {
  if (play.as !== 'idle') return null;
  const drawn = asDrawing(design), pictures = [], { view } = play, letters = new Set(play.pictures.flatMap(({ art }) => [...art.join('')]));
  // (A drawing that is there several times is one, shown several times.)
  const steps = play.pictures.map(({ art, ms, head }) => {
    const one = { art, ...(head && { head }) }, known = pictures.findIndex(other => same(other, one));
    return { ms, pic: known < 0 ? pictures.push(one) - 1 : known, ...(view === 'side' && { side: true }) };
  });
  // (A companion's source can have more colors than a file: only those that are to be seen come along.)
  const its = Object.keys(colors).length > 32 ? ch => letters.has(ch) : () => true, shown = only(follows, ch => Object.hasOwn(colors, ch) && its(ch)), { view: _, ...basis } = on ?? createFigurePictures(drawn).madeOn(view, shown);
  const scene = { id: play.id, name: play.name, as: 'idle', times: play.times ?? 1, rows: [{ is: 'self', [view]: { on: basis, colors: only(colors, its), follows: shown, pictures }, steps: thereAndBack(steps, play.back) }] };
  return isRead(scene, design) ? scene : null;
}

export function copyOf(animation, design, id = newMadeId()) {
  const { play } = animation;
  const copied = its => { const scene = sceneOf({ ...animation, play: { ...its, id } }, design); return scene && { scene, isNew: true }; };
  if (play.as === 'idle') return copied(play);
  // (Flying it has the size of the main drawing, whose last row isn't always the lowest one there is.)
  const lower = play.as === 'fly' ? Math.max(0, createFigurePictures(asDrawing(design)).standing(play.view)?.under ?? 0) : 0, high = play.pictures[0].art.length + lower;
  const pictures = lower && high <= LARGEST ? play.pictures.map(one => ({ ...one, art: [...one.art, ...Array(lower).fill('.'.repeat(one.art[0].length))] })) : play.pictures;
  return copied(numbered({ ...play, pictures }, { as: 'idle' }).play);
}

// The same scene, written the one way: nothing said that is so anyway, and its drawings numbered as they come.
function plainly(scene) {
  const [row] = scene.rows, view = viewIn(row.steps[0]), sheet = row[view], pictures = [], isPlain = { at: [0, 0], turn: 0, size: 1 };
  const steps = row.steps.map(step => {
    const one = sheet?.pictures[step.pic], known = pictures.findIndex(other => same(other, one)), its = Object.fromEntries(Object.entries(step).filter(([key, value]) => !(key in isPlain) || !same(value, isPlain[key])));
    return { ...its, pic: known < 0 ? pictures.push(one) - 1 : known };
  });
  return { ...scene, name: '', rows: [{ ...row, [view]: { ...sheet, pictures }, steps }] };
}

export function animationOf(scene, design) {
  try {
    const [row, ...others] = scene.rows, view = viewIn(row.steps[0]), sheet = row[view];
    if (others.length || !sheet || scene.off || row.steps.some(step => step.pic === undefined || viewIn(step) !== view)) return null;
    const all = row.steps.map(({ pic, ms }) => ({ ...sheet.pictures[pic], ms })), half = all.length / 2 + 1, back = all.length > 3 && Number.isInteger(half) && same(thereAndBack(all.slice(0, half), true), all);
    const play = { id: scene.id, name: cleanName(scene.name) || UNNAMED, as: 'idle', view, ...(back && { back }), times: scene.times, pictures: (back ? all.slice(0, half) : all).map(({ art, ms, head }) => ({ art, ms, ...(head && { head }) })) };
    const out = { play, colors: sheet.colors, follows: sheet.follows, on: { view, ...sheet.on } };
    const read = !design.id || isMadeId(design.id) ? cleanPlay(play, out.colors) : cleanAnimation({ for: design.id, ...out });
    const text = one => JSON.stringify(inOrder(plainly(one)));
    // (What the companion itself is asked before it plays one: whether it goes with its drawing, and has room there.)
    return read && !read.left && isRead(scene, design) && text(sceneOf(out, design)) === text(scene) && !layPlays(asDrawing(design), [play], out).left.length ? out : null;
  } catch { return null; }
}
