// An object, and an animation in which the companion isn't alone (a scene): what is in their files, and the texts of those.
//
//   { "format": "companion-object", "version": 1, "for": "everyone", "object": OBJECT }
//   { "format": "companion-scene", "version": 1, "for": id of a companion, "scene": SCENE }
//
//   OBJECT = { "id", "name", "colors": COLORS, "pictures": [{ "art": rows, "ms" }], "places": PLACES or missing }
//            ms: 80 to 5000, how long that picture shows. A single one has none
//   SCENE  = { "id", "name", "as": "idle": now and then, "times": rounds, "off": true or missing: switched off here,
//            "rows": [THING or SELF], from the back to the front, exactly one SELF }
//   THING  = { "is": "thing", "name", "from": { "id", "mark" } or missing, "colors": COLORS, "pictures": [{ "art": rows }], "places": PLACES or missing,
//            "steps": [STEP] }
//            from: which object it was copied from, and the mark that had then (markOf, without its id and name). Nothing that plays asks
//   SELF   = { "is": "self", "front": VIEW or missing, "side": VIEW or missing, "uses": { view: { part: [right, up, angle] } } or missing, "steps": [STEP] }
//            uses: where each joint was that a step moves, and how it hung at rest, when it was made: to see whether the companion was drawn anew since
//   VIEW   = { "on": { "palette", "art" }, "colors": COLORS, "follows", "pictures": [{ "art": rows, "head": { "cols": [c, c], "top": r } or missing }] }
//            the companion's drawn pictures seen from there; on, follows, head: as in an animation (own-file.js)
//   COLORS = { letter: "#rrggbb" }. One that nothing uses may stay
//   PLACES = { "sit", "sit2", "stand", "hold": [column, row] }, a square of the first picture, from its top left. Only the editor asks
//   STEP   = { "ms", "gone": true } of a thing that isn't there, or { "ms" and, each only where it isn't as usual:
//            "pic"      the number of a picture, from 0. A thing always has it; without one the companion is its own figure
//            "at": [right, up], "turn": radians, "by": "feet", "size": times or [wide, high], "glide": one of GLIDES      (scene-times.js says what they mean)
//            "plane"    "behind" or "front": of all rows without one
//            of the companion only:   "side": true: seen from the side, "left": true: looks left, "sit": true, "joints": { part: radians, from how it hangs at rest } }
//
// A picture has its own size, up to 48 x 48, with its empty rows and columns: the paper is what is placed. How far a value may go: BOUNDS.
//
// Such a file is right or it isn't opened: a field, a word or a value that isn't told here refuses all of it. It is made anew from these fields, and
// has to come out as the very same text, but for the order of the fields. So nothing of it can get lost, and what an older version doesn't know has
// to come with a higher "version". Only a name is mended: what counts as one character depends on the age of the browser.
//
// Reading never throws, whatever the data holds. What can't be known here, as in own-file.js: how long the text is, its format and version, the ids, and
// whether that companion is there and still looks like that. Pure: nothing from Node or the browser.

import { EVERYONE, cleanName, inOrder, isMadeId, isMark } from './made-name.js';
import { headOf, isObject, isWhole } from './made-source.js';
import { followsOf, isForSome, isPaint, mainOf, rowsOf, solidsOf } from './own-file.js';
import { mostAtOnce, roundOf } from './scene-times.js';

// How much there may be. steps, pictures, colors: in a row, those of the companion's pictures in each view. together: steps in all rows.
// ms: all rounds. squares: painted at once (mostAtOnce).
export const MOST = { rows: 24, steps: 48, together: 480, pictures: 24, colors: 32, times: 20, ms: 20000, squares: 8000 };
export const BOUNDS = { step: [80, 20000], picture: [80, 5000], right: [-80, 80], up: [-8, 160], turn: [-26, 26], size: [0.25, 4], joint: [-48, 48], rest: [-7, 7] };
export const GLIDES = ['even', 'soft', 'falls'], PLANES = ['behind', 'front'], PLACES = ['sit', 'sit2', 'stand', 'hold'];
// What turns, by the view it is seen in. (From the side the far arm is behind the body.)
const LEGS = Array.from({ length: 8 }, (_, i) => `leg${i}`);
export const PARTS = { front: ['armL', 'armR', ...LEGS, 'held'], side: ['armR', ...LEGS, 'tail', 'held'] };
const VIEWS = ['front', 'side'];

// ---------- the files ----------
// file: the object in the file's text. `left` is always false: nothing is ever left out.

// Returns { for, object, left } or null.
export function objectParts(file) {
  return readAs(file, 'object', whose => whose === EVERYONE, objectOf, object => object);
}
// Returns { for, scene, left } or null.
export function sceneParts(file) {
  return readAs(file, 'scene', whose => isForSome(whose) && whose !== EVERYONE, sceneOf,
    scene => ({ ...scene, rows: scene.rows.map(row => (row.is === 'thing' ? { ...row, name: nameOf(row) } : row)) }));
}
// isRight: whom it can be for. named: with what else of it has a name.
function readAs(file, thing, isRight, make, named) {
  try {
    const { format, version, ...parts } = file, made = isRight(parts.for) && make(parts[thing]), out = { for: parts.for, [thing]: made };
    if (!made || textOf(out) !== textOf(parts) || !isWithin(made)) return null;
    return { for: parts.for, [thing]: named({ ...made, name: nameOf(made) }), left: false };
  } catch { return null; }
}
const textOf = value => JSON.stringify(inOrder(value));
const nameOf = ({ name }) => cleanName(name) || 'Unnamed';
// Whether a scene is short enough and not too much at once.
const isWithin = made => !made.rows || (made.rows.reduce((n, { steps }) => n + steps.length, 0) <= MOST.together
  && roundOf(made) * made.times <= MOST.ms && mostAtOnce(made) <= MOST.squares);

// The files' texts: the same thing always gives the same one. Nothing is checked here.
export const writeObject = ({ object }) => JSON.stringify({ format: 'companion-object', version: 1, for: EVERYONE, object: inOrder(object) });
export const writeScene = ({ for: id, scene }) => JSON.stringify({ format: 'companion-scene', version: 1, for: id, scene: inOrder(scene) });

// ---------- their parts ----------
// Each gives a new one. null: it can't be used. What only can be missing is left out where it isn't right, and then the texts differ.

const given = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
const some = fields => { const its = given(fields); return Object.keys(its).length ? its : undefined; };
function listOf(json, most, make) {
  if (!Array.isArray(json) || !isWhole(json.length, 1, most)) return null;
  const list = Array.from(json, make);
  return list.every(Boolean) ? list : null;
}
// (+ 0: -0 is 0)
const numberOf = (json, [lo, hi]) => (typeof json === 'number' && json >= lo && json <= hi ? json + 0 : undefined);
function numbersOf(json, ...bounds) {
  const all = Array.isArray(json) && json.length === bounds.length ? bounds.map((its, i) => numberOf(json[i], its)) : [undefined];
  return all.includes(undefined) ? undefined : all;
}
const oneOf = (json, words) => (words.includes(json) ? json : undefined);
const isSet = json => (json === true ? true : undefined);

function objectOf(json) {
  if (!isObject(json) || !isMadeId(json.id) || typeof json.name !== 'string') return null;
  const colors = colorsOf(json), several = json.pictures?.length > 1;
  const pictures = listOf(json.pictures, MOST.pictures, one => {
    const art = artOf(one, colors), [lo, hi] = BOUNDS.picture;
    return art && (!several || isWhole(one.ms, lo, hi)) ? { art, ...(several && { ms: one.ms }) } : null;
  });
  return pictures && given({ id: json.id, name: json.name, colors, pictures, places: placesOf(json.places, pictures[0].art) });
}

function sceneOf(json) {
  if (!isObject(json) || !isMadeId(json.id) || typeof json.name !== 'string' || json.as !== 'idle' || !isWhole(json.times, 1, MOST.times)) return null;
  const rows = listOf(json.rows, MOST.rows, one => (one?.is === 'self' ? selfOf(one) : one?.is === 'thing' ? thingOf(one) : null));
  if (rows?.filter(({ is }) => is === 'self').length !== 1) return null;
  return given({ id: json.id, name: json.name, as: json.as, times: json.times, off: isSet(json.off), rows });
}

function thingOf(json) {
  const colors = colorsOf(json), pictures = listOf(json.pictures, MOST.pictures, one => { const art = artOf(one, colors); return art && { art }; });
  if (typeof json.name !== 'string' || !pictures) return null;
  const steps = listOf(json.steps, MOST.steps, one => stepOf(one, () => pictures));
  return steps && given({ is: 'thing', name: json.name, from: fromOf(json.from), colors, pictures, places: placesOf(json.places, pictures[0].art), steps });
}

function selfOf(json) {
  const views = given(Object.fromEntries(VIEWS.map(view => [view, viewOf(json[view], view)])));
  const steps = listOf(json.steps, MOST.steps, one => stepOf(one, view => views[view]?.pictures ?? [], true));
  const uses = some(Object.fromEntries(VIEWS.map(view => [view, partsOf(json.uses?.[view], view, one => numbersOf(one, BOUNDS.joint, BOUNDS.joint, BOUNDS.rest))])));
  const isKnown = ({ joints = {}, side }) => Object.keys(joints).every(part => Object.hasOwn(uses?.[side ? 'side' : 'front'] ?? {}, part));
  return steps?.every(isKnown) ? given({ is: 'self', ...views, uses, steps }) : null;
}

function viewOf(json, view) {
  if (!isObject(json)) return undefined;
  const on = mainOf({ ...json.on, view }), colors = colorsOf(json);
  const pictures = on && listOf(json.pictures, MOST.pictures, one => {
    const art = artOf(one, colors), head = art && headOf(one.head, art[0].length, art.length);
    return art && { art, ...(head && { head }) };
  });
  return pictures ? { on: { palette: on.palette, art: on.art }, colors, follows: followsOf(json.follows, colors, on.palette), pictures } : undefined;
}

// picturesIn(view): those it can show there.
function stepOf(json, picturesIn, isSelf = false) {
  if (!isObject(json) || !isWhole(json.ms, ...BOUNDS.step)) return null;
  const { ms, pic } = json;
  if (!isSelf && json.gone === true) return { ms, gone: true };
  const side = isSelf ? isSet(json.side) : undefined, isDrawn = isWhole(pic, 0, picturesIn(side ? 'side' : 'front').length - 1);
  if (!isDrawn && !isSelf) return null;
  return given({ ms, pic: isDrawn ? pic + 0 : undefined, at: numbersOf(json.at, BOUNDS.right, BOUNDS.up), turn: numberOf(json.turn, BOUNDS.turn), by: oneOf(json.by, ['feet']),
    size: numberOf(json.size, BOUNDS.size) ?? numbersOf(json.size, BOUNDS.size, BOUNDS.size), glide: oneOf(json.glide, GLIDES), plane: oneOf(json.plane, PLANES),
    ...(isSelf && { side, left: isSet(json.left) }),
    ...(isSelf && !isDrawn && { sit: isSet(json.sit), joints: partsOf(json.joints, side ? 'side' : 'front', one => numberOf(one, BOUNDS.turn)) }) });
}

// What is said of parts of the companion that turn in that view.
const partsOf = (json, view, valueOf) => (isObject(json) ? some(Object.fromEntries(PARTS[view].filter(part => Object.hasOwn(json, part)).map(part => [part, valueOf(json[part])]))) : undefined);
const colorsOf = ({ colors }) => solidsOf(colors, isPaint, MOST.colors);
// Its rows, or null: there has to be something to see.
function artOf(json, colors) {
  const rows = isObject(json) ? rowsOf(json.art, ch => Object.hasOwn(colors, ch)) : null;
  return rows?.some(row => /[^.]/.test(row)) ? rows : null;
}
function placesOf(json, art) {
  const isSquare = place => Array.isArray(place) && place.length === 2 && isWhole(place[0], 0, art[0].length - 1) && isWhole(place[1], 0, art.length - 1);
  return isObject(json) ? some(Object.fromEntries(PLACES.map(name => [name, isSquare(json[name]) ? json[name].map(v => v + 0) : undefined]))) : undefined;
}
const fromOf = json => (isObject(json) && typeof json.id === 'string' && /^[a-z0-9-]{1,40}$/.test(json.id) && isMark(json.mark) ? { id: json.id, mark: json.mark } : undefined);
