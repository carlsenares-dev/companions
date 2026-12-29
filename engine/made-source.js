// What a companion drawn in the pixel editor was made from, as it's kept in its file beside the design: all
// an editor has to know to open it again (made-file.js reads it, maker/source.js changes it, and
// maker/plans/free.js makes the design). Plain data, kept for years. Pure: nothing from Node or the browser.
//
//   { "plan": "free", "by": 1,
//     "kind": "legs" | "noLegs" | "floats",  "height": 1-12 (only floats: rows above the ground),
//     "firm": true (or missing: it squashes and stretches),  "faces": "right" (or missing: it looks at you),
//     "icon": true (or missing: it wasn't made from an app's icon),
//     "colors": { letter: "#rrggbb" },
//     "names": { letter: name }, or missing: for letters of "colors", which thing it is (made-name.js). A letter can go to something
//              else once nothing has it any more, and that gets a name nothing else ever had. So a letter with the same name is the
//              same thing for good, whatever color it has by now, and one without a name is what had that letter first,
//     "front": VIEW,
//     "side": { "from": "front" } | { "from": "plain" } | { "from": "drawn", ...VIEW }, missing with "faces",
//     "skins": [SKIN], or missing: those somebody made for it, in the order they came in,
//     "pointerOn": true, or missing: choosing a pointer animation turned Pointer play on,
//     "plays": [PLAY], or missing: the animations somebody drew for it, in the order they came in,
//     "follows": { letter: letter or limb }, or missing: for the pictures of all plays together,
//     "picks": { "walk", "hop", "sleep", "attack", "pointer": name or id, "fly", "win", "lose": id,
//                "travel", "idle": [names and ids], "no": [names], "dance", "fight": [ids] } }
//            only what a person chose
//   VIEW = { "art": rows, "eyes": PART, "legs": PART, "arms": PART, "hanging": PART,
//            "mouth": BOX (marked by a person) | { "how": "auto", "boxes": [BOX] } | { "how": "none" } (a person said so)
//              or missing (nothing is known of it), "head": { "cols": [c, c], "top": r } or missing }
//   PART = { "how": "none" }
//        | { "how": "auto" | "painted", "boxes": [BOX] }   auto: found in the drawing, painted: marked by a person.
//              Eyes also "keep": true (stay as painted), arms also "turn": for each box the point it turns at
//              or null, [x, y] in half squares from the drawing's top left corner (1 is the middle of the first square)
//        | { "how": "added", ... }                         not in the drawing: the engine's own fields (ADDED below)
//   BOX  = [first column, first row, last column, last row], both ends included, [0, 0] top left
//   SKIN = as in a skin's own file (own-file.js), but never with "from", and with "of" where letters have names. It holds the companion as it was when it was colored,
//            and stays as it is whatever becomes of the drawing: the build step fits it to that (maker/plans/skins.js).
//            Its id counts only in here: a copy of the companion has skins with the same ids
//   PLAY = as in an animation's own file (own-file.js), its pictures in letters of "colors". They stay as they were painted
//            whatever becomes of the drawing: the build step lays those that are picked into the design as long as they fit it
//            (maker/plans/plays.js). Its id counts only in here, too, and no skin has the same one
//   "follows": what a letter in the pictures was on the companion when it was painted: the letter of "colors", or the limb
//            ("arms", "hands", "armsR", "handsR", "legs", "feet"). In a skin it has the color of that one. A letter without an
//            entry keeps its own color, unless something on the companion has the very same: then it goes along with that. There
//            is one map because a letter can say only one thing, whichever play it is in.
//            The letters that only a design has (the build step gives some to painted eyes) are never in it: another
//            drawing has others
//   "picks": beside a move's name, "walk", "sleep" and "attack" can have the id of a play, "fly" has nothing else, and "idle" can have
//            both. "dance" has only the ids of plays, those that are on: the ready dances are no picks. One waits there, and nothing is
//            wrong with the file: when no play has that id, when it's for another moment, and when it can't be laid in
//
// How much there can be, and what becomes of the rest: MOST.skins skins, MOST.plays plays, MOST.idle names or ids in "idle", and as many
// ids in "dance". A play comes whole or not at all, and of two with one id it's the first. What is too many, isn't right or isn't
// known is left out alone, and as something is missing then, made-file.js locks the file: no version writes over what it can't
// read. So what this one lets in has to open for good.
//
// The drawing is as it was painted, with its limbs and eyes in it; "." is nothing.
//
// "icon" is a mark: the drawing began as the icon of an app, which is somebody else's picture, so the companion isn't saved as a
// file to hand on (saveFile in maker/companions.js). It goes along with whatever is done to the drawing, and nothing takes it
// away. The design doesn't have it. (A version from before the mark locks such a file, as with anything it doesn't know.)
//
// "by" goes up when the same source would mean something else. A source with a higher one, or with anything in
// it that isn't known here, would lose something if this version wrote it again: made-file.js locks such a file.

import { MADE_MOVES } from './made-moves.js';
import { NAMES, PAINT_LETTERS, cleanDesign } from './design-check.js';
import { isMadeId } from './made-name.js';
import { LIMBS, cleanOwnSkin, cleanPlay, followsOf, namesOf } from './own-file.js';
import { MOMENTS, PICKED, SWITCHED } from './play-moments.js';

export const FREE_BY = 1;
export const KINDS = ['legs', 'noLegs', 'floats'];
export const PARTS = ['eyes', 'legs', 'arms', 'hanging'];
export const MOST = { colors: 64, eyes: 8, mouth: 1, legs: 12, arms: 2, hanging: 8, height: 12, skins: 12, plays: 16, idle: 12 };
export const SMALLEST = 4, LARGEST = 48;         // squares a side of a drawing

// The letters a drawing's colors get, in this order. The rest of the check's list (COLOR_LETTERS) is for what the
// build step adds.
export { PAINT_LETTERS };

// The engine's fields an added part can have (README.md, "design.json"): without those that are about painted
// eyes, about things it holds, and without marks of their own.
export const ADDED = {
  eyes: ['style', 'at', 'w', 'h', 'color', 'white', 'iris', 'lid', 'glow', 'look'],
  legs: ['style', 'cols', 'width', 'length', 'color', 'foot', 'footRows', 'art', 'sideArt', 'give'],
  arms: ['style', 'row', 'at', 'width', 'length', 'sleeve', 'color', 'hand', 'swing', 'rest', 'art', 'artR', 'sideArt', 'right', 'only', 'side'],
  hanging: ['parts', 'turn', 'every'],
};

export const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
export const isWhole = (value, lo, hi) => Number.isInteger(value) && value >= lo && value <= hi;
const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
// At most the first `most` of a list: how long one in a file is says nothing about how long it may be.
const listOf = (value, most) => (Array.isArray(value) ? value.slice(0, most) : []);

// Whether two pieces of plain data are the same, in whatever order their fields are.
// A later version's file can be locked before its depth is checked.
export function same(a, b) {
  if (a === b) return true;
  const pending = [[a, b]];
  while (pending.length) {
    const [left, right] = pending.pop();
    if (left === right) continue;
    if (Array.isArray(left)) {
      if (!Array.isArray(right) || left.length !== right.length) return false;
      for (let i = 0; i < left.length; i++) pending.push([left[i], right[i]]);
    } else {
      if (!isObject(left) || !isObject(right)) return false;
      const keys = Object.keys(left);
      if (keys.length !== Object.keys(right).length) return false;
      for (const key of keys) {
        if (!Object.hasOwn(right, key)) return false;
        pending.push([left[key], right[key]]);
      }
    }
  }
  return true;
}

// A new source with everything known here that is right, or null when it can't be used: another plan or version,
// no kind, or a drawing that isn't one. A part that isn't right is left out ("none"), and so is any other field.
// Never throws, whatever the data holds.
export function cleanSource(json) {
  try { return sourceOf(json); } catch { return null; }
}
function sourceOf(json) {
  if (!isObject(json) || json.plan !== 'free' || json.by !== FREE_BY || !KINDS.includes(json.kind)) return null;
  const colors = colorsOf(json.colors), names = colors && namesOf(json.names, ch => Object.hasOwn(colors, ch));
  const front = colors && viewOf(json.front, colors);
  if (!front) return null;
  const faces = json.faces === 'right', side = faces ? null : sideOf(json.side, colors), skins = Array.isArray(json.skins) ? skinsOf(json.skins) : null;
  return { plan: 'free', by: FREE_BY, kind: json.kind, ...(json.kind === 'floats' && { height: isWhole(json.height, 1, MOST.height) ? json.height : 2 }),
    ...(json.firm === true && { firm: true }), ...(json.icon === true && { icon: true }), ...(json.pointerOn === true && { pointerOn: true }),
    ...(faces && { faces: 'right' }), colors, ...(names && { names }), front, ...(side && { side }), ...(skins && { skins }),
    ...(Array.isArray(json.plays) && { plays: playsOf(json.plays, colors, skins ?? []) }), ...(isObject(json.follows) && { follows: followsOf(json.follows, colors, { ...colors, ...Object.fromEntries(LIMBS.map(name => [name, true])) }) }), picks: picksOf(json.picks) };
}

// Those that are right, as many as there may be. Of two with the same id it's the first.
function skinsOf(json) {
  const skins = new Map();
  for (const one of json) {
    if (skins.size === MOST.skins) break;
    const skin = cleanOwnSkin(one, { inFile: false })?.skin;
    if (skin && !skins.has(skin.id)) skins.set(skin.id, skin);
  }
  return [...skins.values()];
}
function playsOf(json, colors, skins) {
  const plays = new Map(), taken = new Set(skins.map(({ id }) => id));
  for (const one of json) {
    if (plays.size === MOST.plays) break;
    const play = cleanPlay(one, colors)?.play;
    if (play && !plays.has(play.id) && !taken.has(play.id)) plays.set(play.id, play);
  }
  return [...plays.values()];
}

function colorsOf(json) {
  if (!isObject(json)) return null;
  const letters = Object.keys(json);
  if (!letters.every(ch => ch.length === 1 && PAINT_LETTERS.includes(ch) && isColor(json[ch]))) return null;
  return Object.fromEntries(letters.map(ch => [ch, json[ch]]));
}

function sideOf(json, colors) {
  if (isObject(json) && json.from === 'plain') return { from: 'plain' };
  const view = isObject(json) && json.from === 'drawn' ? viewOf(json, colors) : null;
  return view ? { from: 'drawn', ...view } : { from: 'front' };
}

function viewOf(json, colors) {
  if (!isObject(json) || !Array.isArray(json.art)) return null;
  const { art } = json, h = art.length, w = art[0]?.length;
  if (!isWhole(w, SMALLEST, LARGEST) || !isWhole(h, SMALLEST, LARGEST)) return null;
  if (!art.every(row => typeof row === 'string' && row.length === w && [...row].every(ch => ch === '.' || Object.hasOwn(colors, ch)))) return null;
  const view = { art: [...art] }, mouth = mouthOf(json.mouth, w, h), head = headOf(json.head, w, h);
  for (const part of PARTS) view[part] = cleanPart(part, json[part], view.art, colors) || { how: 'none' };
  if (mouth) view.mouth = mouth;
  if (head) view.head = head;
  return view;
}

// The part of a box that is in a drawing of w by h, or null.
export function boxOf(json, w, h) {
  if (!Array.isArray(json) || json.length !== 4 || !json.every(Number.isSafeInteger)) return null;
  const box = [Math.max(0, json[0]), Math.max(0, json[1]), Math.min(w - 1, json[2]), Math.min(h - 1, json[3])];
  return box[0] <= box[2] && box[1] <= box[3] ? box : null;
}

// What a view says of its mouth, or null when that isn't right.
export function mouthOf(json, w, h) {
  if (!isObject(json)) return boxOf(json, w, h);
  if (json.how === 'none') return { how: 'none' };
  const box = json.how === 'auto' ? boxOf(listOf(json.boxes, 1)[0], w, h) : null;
  return box && { how: 'auto', boxes: [box] };
}
// Any part of a view as a PART, also its mouth, which is written shorter.
export const partIn = (view, part) => (part !== 'mouth' ? view[part] : Array.isArray(view.mouth) ? { how: 'painted', boxes: [view.mouth] } : view.mouth ?? { how: 'auto', boxes: [] });

export function headOf(json, w, h) {
  const box = isObject(json) && Array.isArray(json.cols) && json.cols.length === 2 ? boxOf([json.cols[0], json.top, json.cols[1], json.top], w, h) : null;
  return box && { cols: [box[0], box[2]], top: box[1] };
}

// One part of a view, or null when it isn't one.
export function cleanPart(part, json, art, colors) {
  if (!isObject(json)) return null;
  const { how } = json, w = art[0].length, h = art.length;
  if (how === 'none') return { how };
  if (how === 'added') return addedOf(part, json, art, colors);
  if ((how !== 'auto' && how !== 'painted') || !Array.isArray(json.boxes)) return null;
  const all = listOf(json.boxes, MOST[part]).map(box => boxOf(box, w, h)), kept = all.map((box, i) => (box ? i : -1)).filter(i => i >= 0);
  if (how === 'painted' && !kept.length) return { how: 'none' };           // (nothing found yet is something, nothing marked isn't)
  const turn = part === 'arms' && Array.isArray(json.turn) ? kept.map(i => pointOf(json.turn[i], w, h)) : null;
  return { how, boxes: kept.map(i => all[i]), ...(part === 'eyes' && json.keep === true && { keep: true }), ...(turn && { turn }) };
}
const pointOf = (json, w, h) => (Array.isArray(json) && json.length === 2 && isWhole(json[0], 0, 2 * w) && isWhole(json[1], 0, 2 * h) ? [...json] : null);

// An added part goes through the check of designs, on a plain drawing of the same size.
function addedOf(part, json, art, colors) {
  const palette = { ...colors }, letter = Object.keys(colors)[0] ?? 'A';
  palette[letter] ??= '#000000';
  let got;
  try {
    const fields = Object.fromEntries(ADDED[part].filter(key => Object.hasOwn(json, key)).map(key => [key, json[key]]));
    // (What hangs from it can be longer than its drawing, or begin under it: the build step makes room.)
    const ends = part === 'hanging' ? listOf(fields.parts, MOST.hanging).map(q => [q?.at?.[1], q?.art?.length]).filter(ends => ends.every(n => isWhole(n, 0, LARGEST))).map(([r, long]) => r + long) : [];
    const rows = Math.min(LARGEST, Math.max(art.length, ...ends));
    got = cleanDesign({ name: 'Part', body: { kind: 'art', art: Array(rows).fill(letter.repeat(art[0].length)), palette, [part]: fields } }, { made: true }).design.body[part];
  } catch { return null; }
  const there = { eyes: q => q.style !== 'none' && q.at.length, legs: q => q.style !== 'none' && q.cols?.length, arms: q => q.style !== 'none', hanging: q => q.parts?.length };
  return got && there[part](got) ? { how: 'added', ...got } : null;
}

// The places in "moves" that have one move, and those that have several. And those that can have an animation of its own, one
// (PICKED) or several (SWITCHED). "fly", "win", "lose", "dance" and "fight" have only animations in "picks", so they're not in ONE or SOME.
export const ONE = ['walk', 'hop', 'sleep', 'attack', 'pointer'], SOME = ['travel', 'idle'], PLAYED = MOMENTS;
const WITH_ONE = [...new Set([...ONE, ...PICKED])], WITH_SOME = [...new Set([...SOME, ...SWITCHED])];
// Whether that place can have a move of this name.
export const mayPick = (as, name) => (as === 'no' ? NAMES.actions.includes(name) : typeof name === 'string' && Object.hasOwn(MADE_MOVES, name) && MADE_MOVES[name].as.includes(as));
// The id of an animation stays in any place that can have one, whether there is one with that id or not.
const mayStay = (as, name) => mayPick(as, name) || (PLAYED.includes(as) && isMadeId(name));
export function picksOf(json) {
  const picks = {};
  if (!isObject(json)) return picks;
  for (const as of WITH_ONE) if (Object.hasOwn(json, as) && mayStay(as, json[as])) picks[as] = json[as];
  for (const as of [...WITH_SOME, 'no']) if (Array.isArray(json[as])) picks[as] = [...new Set(listOf(json[as], 64))].filter(name => mayStay(as, name)).slice(0, as === 'no' ? 64 : MOST.idle);
  return picks;
}
