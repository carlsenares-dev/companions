// The things somebody has put into animations before, so that they can be put into another one. Nothing is kept for it: they are read out of the
// animations that are there, also unfinished ones, so what was only in one that is gone is gone with it. Pure: nothing from Node or the browser.
//
//   thingsUsed(scenes)   [{ object, from, for, changed }], the one used last first, MOST_USED at the most
//     scenes    [{ scene, for, changed }] in any order. scene: as sceneParts (engine/scene-file.js) gives it. An unfinished one can have names and
//               pictures that are empty. for: the companion it is for. changed: when, a number that is higher the later it was
//     object    { name, colors, pictures: [{ art, ms }], places } as in the file of an object, but without an id. It looks as it did in that animation,
//               whatever has become of it elsewhere. name: "" when it never had one
//     from      the object it was a copy of ({ id, mark }), or null. It may have been drawn on since
//     for, changed      those of the animation it was used in last
//
// The same thing is there once: one that has the same pictures in the same colors, whatever it is called, in which letters its colors are written and
// how long each picture shows. It has the name it got last. What is the same in another color is another thing.
//
// An animation says how long a step takes, and not a picture. So each picture takes as long as it showed when it came for the first time.
import { BOUNDS } from '../engine/scene-file.js';

export const MOST_USED = 24;
const UNSEEN_MS = 200;                                         // a picture that no step showed

const isPainted = ({ art }) => art.some(row => /[^.]/.test(row));

// How long a picture showed the first time, all steps in a row that have it.
function firstShown(steps, pic) {
  const from = steps.findIndex(step => step.pic === pic);
  if (from < 0) return UNSEEN_MS;
  let ms = 0;
  for (let i = from; steps[i]?.pic === pic; i++) ms += steps[i].ms;
  return Math.min(Math.max(ms, BOUNDS.picture[0]), BOUNDS.picture[1]);
}

// A row of an animation as an object, or null when nothing is painted. A picture without a square can't be in one. (The places are squares of the first.)
function objectOf({ name, colors, pictures, places, steps }) {
  const painted = pictures.flatMap((one, pic) => (isPainted(one) ? [{ art: one.art, pic }] : []));
  if (!painted.length) return null;
  return { name: name ?? '', colors, pictures: painted.map(({ art, pic }) => ({ art, ...(painted.length > 1 && { ms: firstShown(steps, pic) }) })), ...(places && painted[0].pic === 0 && { places }) };
}

// A text that is the same for two that look the same: each color is told by when it comes first.
function lookOf({ colors, pictures }) {
  const seen = new Map(), numberOf = ch => {
    const color = colors[ch].toLowerCase();
    if (!seen.has(color)) seen.set(color, seen.size.toString(36));
    return seen.get(color);
  };
  const arts = pictures.map(({ art }) => art.map(row => row.replace(/[^.]/g, numberOf)).join('/'));
  return [...arts, ...seen.keys()].join(' ');
}

export function thingsUsed(scenes) {
  const used = new Map(), latest = [...scenes].sort((a, b) => (b.changed || 0) - (a.changed || 0));
  for (const { scene, for: whose, changed } of latest) {
    // From the front to the back: what is put in comes to the front.
    for (const row of scene.rows.toReversed()) {
      const object = row.is === 'thing' ? objectOf(row) : null;
      if (!object) continue;
      const look = lookOf(object), there = used.get(look);
      if (!there) {
        if (used.size === MOST_USED) return [...used.values()];
        used.set(look, { object, from: row.from ?? null, for: whose, changed });
      } else if (!there.object.name) there.object.name = object.name;
    }
  }
  return [...used.values()];
}
