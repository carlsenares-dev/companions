// What a person made for one of our companions, laid into its design. Whoever asks keeps the design as it was loaded: skins and
// animations go into that one every time, never into what came out before.
//
//   effective(base, { skins, animations, scenes, plays, does }, failed, had) → { design, again, gone, rests }
//
//   base        the design as it was loaded. One that has "plays" of its own (a companion somebody made) keeps those as they
//               are: no animation goes in
//   skins       as cleanOwnSkin (engine/own-file.js) gives them, in the order they are listed in
//   animations  all there are for this companion, picked or not, each { colors, follows, on, play } as cleanAnimation gives it
//   scenes      the animations with things in them that there are for it, as sceneParts (engine/scene-file.js) gives each `scene`
//   plays, does as the settings have them: { walk, fly, sleep, attack }, each the id of an animation, and the switches by the
//               names of the moves, where one for now and then and a dance have the name playName gives them
//   failed      called with the error of one that made the fitting throw: only that one is left out
//   had         the design it has now, where there is one: an animation with things in it that is still the same stays the same object
//   → design    base with the animations that play (layOwn in engine/own-play.js), those for now and then and the dances among
//               its moves too (withPlays in engine/plays.js), and each skin under design.skins[id] after ours. Each skin is fitted to
//               base, without any picture, and then its paint goes on the pictures as well (engine/play-paint.js). With nothing to
//               lay in it is base itself
//   → again     id -> what the person should look at in that skin (fitSkin), for each of the skins
//   → gone      the ids of the skins that couldn't be fitted: they aren't in the design
//   → rests     [{ id, why }], the animations that can't play now, whatever is worn, in the order they were given: "redrawn",
//               "kind", "size", "empty", "room" (engine/own-play.js), or "wrong" with an error. Of one that isn't picked only
//               "redrawn" (or "wrong") is said, since it isn't laid in. In which of our skins one that plays rests is in design.plays ("notIn").
//               Then those of the scenes, whose ids are the ones their entries would have (sceneId in engine/play-pictures.js)
//
//   pushedOut(base, { animations, plays, does }, animation) → { why, out }, asked before it is kept
//
//   animation   a new one, or one in the place of that with its id. It counts as picked for its moment, or as switched on where does
//               doesn't say otherwise
//   → why       why it couldn't play itself, else null
//   → out       the ids of those that play now and wouldn't have room beside it any more
//
// Which ones are to play: for walking, flying, sleeping and a bug the picked one, if it is for that moment, and all those for now
// and then and all dances. There isn't room for many (Medusa has it for one of six pictures, Bit for seven), so they go in in this
// order: walk, fly, sleep, attack, then those for now and then that are switched on, the dances that are, and last those for now and
// then and the dances that are switched off, each by their ids. One that is switched off is there too where there is room, so Show
// me has it.
//
// What plays stays the very same as long as nothing about it changed: design.plays and design.body are the same objects as in the
// answer before, and an animation goes on in the middle (play-pictures.js asks for the same object). That holds when a skin, a
// name, a switch or an animation that doesn't play was changed. When another one comes, goes or is changed, design.plays and
// design.body are new, and each of the others is still the same object in there. A new name goes only where the menu reads it: to
// the move of that name (withPlays in engine/plays.js registers it).
//
// Those with things in them come after all others, by their ids, also in a companion that has "plays" of its own, and need no room among its
// looks. Each is an entry for now and then with the scene in it (play-pictures.js), and the same object for as long as the scene is, whatever
// it's called and whether it's switched on. So is design.plays, and design.moves with it, while none of all of them has changed. What the
// companion's own pictures in it need is in its entry, too ("notIn" and "drawn": fitScene in engine/fit-scene.js). A skin that comes, goes or is changed is put into those, and the entry stays.
//
// Nothing given to it is changed, and the same base and set always give the same. What came out for a skin, and what is laid in,
// is kept with the base: when one of twelve skins changes, the others aren't fitted again.
//
// One whose body is a block (Clawd) gets all of it on the drawing there is of that (engine/block.js), and it's the block again
// that comes out. The drawing of a base and the block of a drawn body are always the same ones, so all of the above holds.

import { readyPictures } from '../engine/beginnings.js';
import { asBlock, asDrawing } from '../engine/block.js';
import { fitScene } from '../engine/fit-scene.js';
import { fitPlay, layOwn } from '../engine/own-play.js';
import { fitSkin } from '../engine/own-skin.js';
import { paintPictures } from '../engine/play-paint.js';
import { PICKED, SWITCHED } from '../engine/play-moments.js';
import { playName, sceneId } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { roundOf } from '../engine/scene-times.js';
import '../engine/scenes.js';                                  // (it plays those with things in them, and says so to plays.js)

// base -> { fits: a skin as text -> what fitSkin gave, laid: the animations in it (playsOn), alone: one that isn't picked, as
// text -> why it rests }
const kept = new WeakMap();

export function effective(base, { scenes = [], ...set } = {}, failed, had) {
  const { design, rests, ...rest } = laidInto(asDrawing(base), set, failed), fits = fitsOf(base, scenes, set.skins, failed);
  return { design: withScenes(asBlock(base, design), scenes.filter(scene => fits.get(scene) && !fits.get(scene).why), fits, had), ...rest,
    rests: [...rests, ...scenes.flatMap(scene => (fits.get(scene)?.why ? [{ id: sceneId(scene.id), why: fits.get(scene).why }] : []))] };
}
// (unnamed: they are laid in to be drawn only, and are nobody's moves.)
function laidInto(base, { skins = [], animations = [], plays = {}, does = {}, unnamed = false }, failed = () => {}) {
  const before = kept.get(base), fits = new Map(), fitted = {}, again = {}, gone = [];
  const files = base.plays?.length ? [] : animations, laid = playsOn(base, { animations: files, plays, does, unnamed }, before?.laid, failed);
  for (const one of skins) {
    const { id } = one, text = JSON.stringify(one), fit = before?.fits.get(text) ?? tried(() => fitOne(one, base), { skin: null, again: [] }, failed);
    fits.set(text, fit);
    again[id] = fit.again;
    if (fit.skin) fitted[id] = onPictures(id, fit.skin, laid, base, failed); else gone.push(id);
  }
  const { design } = laid, alone = new Map(), rests = restingOf(base, files, laid, before?.alone, alone, failed);
  // Both previews get the skins already fitted. The scene's pictures have only just been added to their drawings.
  if (unnamed && laid.painted) for (const [id, skin] of Object.entries(design.skins ?? {})) {
    if (skin.ink && !fitted[id]) fitted[id] = tried(() => paintPictures(design, id, view => readyPictures(base, view)), skin, failed);
  }
  kept.set(base, { fits, laid, alone });
  return { design: Object.keys(fitted).length ? { ...design, skins: { ...design.skins, ...fitted } } : design, again, gone, rests };
}

export function pushedOut(base, { animations = [], plays = {}, does = {} }, animation) {
  const { id, as } = animation.play, all = [...animations.filter(({ play }) => play.id !== id), animation];
  const now = leftOf(base, { animations, plays, does }), next = leftOf(base, { animations: all, plays: PICKED.includes(as) ? { ...plays, [as]: id } : plays, does });
  return { why: next.get(id) ?? null, out: [...next].filter(([one, why]) => one !== id && why === 'room' && !now.has(one)).map(([one]) => one) };
}
const leftOf = (base, set) => new Map(laidIn(asDrawing(base), toPlay(base, set), () => {}).left.map(({ id, why }) => [id, why]));

// What `make` gives, or `other` when it throws: what goes wrong with one of them stays with that one.
function tried(make, other, failed) {
  try { return make(); } catch (error) { failed(error); return other; }
}

// ---------- animations ----------
// Those that are to play, those that matter most first.
function toPlay(base, { animations, plays, does }) {
  const its = as => animations.filter(({ play }) => play.as === as), byId = (a, b) => (a.play.id < b.play.id ? -1 : 1), isOn = ({ play }) => does[playName(base, play)] !== false;
  const picked = PICKED.flatMap(as => its(as).filter(({ play }) => play.id === plays[as])), switched = SWITCHED.flatMap(as => its(as).sort(byId));
  return [...picked, ...switched.filter(isOn), ...switched.filter(one => !isOn(one))];
}

// The animations of a set, laid into the base: { design, left (layOwn), texts, order, all, what, painted }. was: the same as it was
// before.
//   texts        id -> the animation as text, without its name
//   order, all   those that were to play, as text: in their order, and in any
//   what         those of them that are in the design
//   painted      a skin -> the same with its paint on the pictures. Missing where nothing was laid in
function playsOn(base, set, was, failed) {
  const files = toPlay(base, set);
  if (!files.length) return { design: base, left: [], order: '', all: '', what: '' };
  const texts = files.map(({ colors, follows, on, play: { name, ...play } }) => JSON.stringify([colors, follows, on, play])), asOne = texts => [...texts].sort().join('\n');
  const order = texts.join('\n'), all = asOne(texts), byId = new Map(files.map(({ play }, i) => [play.id, texts[i]])), laid = () => {
    if (order === was?.order) return was;
    // (Switched on or off, where all of them have room.)
    if (all === was?.all && !was.left.some(({ why }) => why === 'room')) return { ...was, order };
    const { design, left } = laidIn(base, files, failed), out = new Set(left.map(({ id }) => id)), what = asOne(texts.filter((_, i) => !out.has(files[i].play.id)));
    if (what === was?.what) return { ...was, order, all, left };
    const { moves } = set.unnamed ? design : withPlays(design), same = play => (was?.texts?.get(play.id) === byId.get(play.id) ? was.design.plays?.find(({ id }) => id === play.id) : null);
    return { design: design.plays ? { ...design, plays: design.plays.map(play => same(play) ?? play), moves } : design, left, texts: byId, order, all, what, painted: new WeakMap() };
  };
  // (The name each has now, for the menu.)
  const now = laid(), names = new Map(files.map(({ play }) => [play.id, play.name])), { plays } = now.design;
  if (plays && !set.unnamed) withPlays({ ...now.design, plays: plays.map(play => ({ ...play, label: names.get(play.id) })) });
  return now;
}

function laidIn(base, files, failed) {
  const wrong = files => files.map(({ play }) => ({ id: play.id, why: 'wrong' }));
  try { return layOwn(base, files); } catch (error) {
    // (Whichever can't be laid in alone is to blame.)
    const bad = files.filter(file => !tried(() => layOwn(base, [file]), null, failed));
    if (!bad.length) { failed(error); return { design: base, left: wrong(files) }; }
    const { design, left } = laidIn(base, files.filter(file => !bad.includes(file)), failed);
    return { design, left: [...left, ...wrong(bad)] };
  }
}

// was: what was found about each that isn't to play, the time before. now: the same for this time.
function restingOf(base, files, { design, left }, was, now, failed) {
  const whys = new Map(left.map(({ id, why }) => [id, why])), playing = new Set(design.plays?.map(({ id }) => id));
  const whyAlone = file => {
    const text = JSON.stringify(file);
    now.set(text, was?.has(text) ? was.get(text) : tried(() => fitPlay(file, base).why, 'wrong', failed));
    return now.get(text);
  };
  return files.flatMap(file => {
    const { id } = file.play, why = whys.get(id) ?? (playing.has(id) ? null : whyAlone(file));
    return why ? [{ id, why }] : [];
  });
}

// ---------- animations with things in them ----------
const texts = new WeakMap();                                   // an entry -> its scene as text, without what changes nothing about how it plays
const madeOf = new WeakMap();                                  // design.plays with such entries -> the design that they were added to
function withScenes(design, scenes, fits, had) {
  const its = [...scenes].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!its.length) return design;
  const before = had?.plays ?? [], entries = its.map(scene => entryOf(scene, fits.get(scene), before)), all = [...(design.plays ?? []), ...entries], from = madeOf.get(before);
  const isSame = from?.plays === design.plays && from?.moves === design.moves && before.length === all.length && all.every((play, i) => play === before[i]);
  const plays = isSame ? before : all, off = its.filter(({ off }) => off).map(({ id }) => [playName(design, { id: sceneId(id) }), false]);
  // (Registered with the name each has now, for the menu. The others are among its moves already.)
  const { moves } = withPlays({ ...design, plays: entries.map((play, i) => ({ ...play, label: its[i].name })) });
  if (!isSame) madeOf.set(plays, design);
  return { ...design, plays, moves: isSame ? had.moves : moves, ...(off.length && { does: { ...design.does, ...Object.fromEntries(off) } }) };
}
const textOf = ({ name, off, from, ...its }) => JSON.stringify(its);
function entryOf(scene, { notIn, drawn }, before) {
  const id = sceneId(scene.id), text = textOf(scene), same = before.find(play => play.id === id && texts.get(play) === text);
  const play = same ?? { id, label: scene.name, as: scene.as, view: 'front', steps: [], times: scene.times, ms: roundOf(scene), scene };
  texts.set(play, text);
  return drawn ? Object.assign(play, { notIn, drawn }) : play;
}

// What fitScene says of each that can be played, by the scene. It is kept with the base for as long as the scene is among them, and worked out
// again only for other skins.
const fitted = new WeakMap();                                  // base -> a scene as text -> { fit, skins: those it was made with, as text }
function fitsOf(base, scenes, skins = [], failed = () => {}) {
  const before = fitted.get(base), now = new Map(), its = JSON.stringify(skins), lay = (own, animations) => laidInto(own, { skins, animations, unnamed: true }, failed);
  const fits = new Map(scenes.map(scene => {
    const text = textOf(scene), kept = before?.get(text), isSame = kept && (kept.skins === its || !kept.fit.own);
    const fit = isSame ? kept.fit : tried(() => fitScene(scene, base, lay, kept?.fit), { why: 'wrong' }, failed);
    now.set(text, { fit, skins: its });
    return [scene, fit];
  }));
  if (scenes.length) fitted.set(base, now);
  return fits;
}

// ---------- skins ----------
// (from: which skin of ours it was started from. An animation that isn't for that skin isn't for this one either: "notIn" in
// play-pictures.js.)
function fitOne(one, base) {
  const { skin, again } = fitSkin(one, base), { from } = one;
  return { skin: skin && from !== undefined ? { ...skin, from } : skin, again };
}

// The skin with its paint on the pictures of the animations, worked out once for each. One that was started from a skin of ours
// with drawings of its own has those from there, and there the pictures are among them. Where none of them plays none is needed,
// and a companion with animations in its own design keeps them as they are.
function onPictures(id, skin, { design, painted }, base, failed) {
  if (!painted || !design.plays?.some(({ notIn = [] }) => !notIn.includes(skin.from))) return skin;
  if (!painted.has(skin)) {
    const whole = skin.body ? { ...skin, body: design.skins[skin.from].body } : skin;
    painted.set(skin, tried(() => paintPictures({ ...design, skins: { ...design.skins, [id]: whole } }, id, view => readyPictures(base, view)), whole, failed));
  }
  return painted.get(skin);
}
