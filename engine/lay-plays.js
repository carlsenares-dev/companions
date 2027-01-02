// Lays the animations a person drew into a companion's design, so the engine can play them (plays.js): each picture
// becomes a look, with the engine's eyes back in it where they can be found, and with its colors as letters of the design.
//
//   layPlays(design, plays, { colors, follows, each })  → { design, left }
//
//   plays    clean ones (cleanPlay in own-file.js), only those that are to play, those that matter most first
//   colors   letter -> "#rrggbb", of all letters in their pictures
//   follows  letter -> the letter of the design it was drawn as, or the name of the limb (standing.js), for those that have
//            one. Without that letter or limb in the design it counts for nothing
//   each     id -> { colors, follows, notIn }, for animations with letters of their own (each from a file of its own): for
//            that one these count, in the place of the two above.
//            notIn: the skins of the design it rests in, by their keys (own-play.js). With this list, also an empty one, its
//            pictures go into the looks of every skin that has some of its own, too, so it plays in all the others. Without
//            the list it rests wherever a skin has looks of its own
//   design   a new one, with "plays" and their looks as play-pictures.js tells it. The one given isn't changed. If that one
//            has plays, those, their looks and the colors only they have go first, so laying the same in again gives the
//            same. Without anything to lay in or to take out it is the one given
//   left     [{ id, why }], those that can't play with this body. Nothing of them is in the design. why:
//              kind   a walk for one that never walks (one that floats, or Corner), flying for one that doesn't float
//              size   its pictures are wide in odd and the main drawing of that view in even, or the other way round;
//                     flying they aren't as large as it; or it has no drawing for that view
//              empty  too little to see in a picture, also with its eyes shut and in each skin of its own it plays in
//              room   too many of them, too many looks, letters or drawings, or too many squares in one frame; or there is
//                     one with that id. Each is asked for beside those before it in the list that are in, so a smaller one
//                     after it can still fit
//
// And the other way, for one who is given a design and knows whose animations can be in it (maker/stage-check.js):
//
//   withoutPlays(design)     it without its plays, their looks and the letters that only those have
//   laidOver(base, design)   base with the plays of that design, or null. Of the design only these are read, and all of it
//                            is new data that the check let through: null when it has a word to say about any of it, a letter
//                            isn't one of those that pictures get, or too much or too little of it would be drawn. base has to
//                            be known to be good itself: nobody looks at it here. Where layPlays was given `notIn`, that comes
//                            along: the skins an animation rests in, and its pictures in the looks of the others
//
// And for the paint of a skin on the pictures (play-paint.js):
//
//   howLaid(design)          how each picture of a design from layPlays was laid in, or null for any other: { own, pictures }.
//                            own: what is known of it at rest (known, below), pictures: [{ view, name, corner: its first column
//                            and row in the squares of standing.js, lies: how far its body and its head went (movedIn), eyes: how
//                            far its eyes did, where they shut in it (eyesIn), else null }]
//
// What fits is asked of the check (design-check.js). For a companion that somebody made it has to take the whole design
// without a word. One of ours, or a player's, isn't put through it, since it has fields the check doesn't let anybody
// have: there the same questions are asked of the pictures alone, and its own drawings count for nothing. But its looks
// count, since there is one limit for all of a view: Medusa has 38 from the front, which leaves room for 10 pictures.
//
// Pure: nothing from the browser.

import { limbColors } from './arms.js';
import { atRest, laidFlat, mainOf, squareOf, standsAtRest } from './at-rest.js';
import { asBlock, asDrawing } from './block.js';
import { airborne, possible, walks, walkStyle } from './catalog.js';
import { ALIKE, apart, farApart, lightness, opaque, toLab } from './color.js';
import { DesignError, LIMITS, MOVE_LETTERS, begin, cleanDesign, cleanPlays, colorsOf, countSquares, drawn, drawnAs, isColor, kindOf, spend, staysSeen, takePictures } from './design-check.js';
import { SEEN } from './clickable.js';
import { clamp } from './core.js';
import { colorOf as colorOfTag } from './pixels.js';
import { LIMB_LETTERS, PICTURE_LETTERS, isPicture } from './play-pictures.js';
import { buildCompanion, headOf } from './rig.js';
import { lookFor } from './skins.js';
import { eyePlaces, figureOf, withEyes } from './standing.js';

// (Of a block all of this goes for the drawing there is of it: block.js.)
const isBlock = design => asDrawing(design) !== design;

export const layPlays = (design, plays, options) => wholeOf(laying(design, plays, options));
export function wholeOf(pieces) { for (;;) { const { done, value } = pieces.next(); if (done) return value; } }
// The same in pieces, one for each animation: for who has no time for all of it at once (many large pictures take tens of milliseconds).
export function* laying(design, plays, { each = {}, ...shared } = {}) {
  if (isBlock(design)) { const { design: next, left } = yield* laying(asDrawing(design), plays, { each, ...shared }); return { design: asBlock(design, next), left }; }
  const base = withoutPlays(design), left = [];
  if (!plays.length) return { design: base, left };
  const own = known(base), forAll = inLetters(own, shared), pictures = [], restsIn = ({ id }) => (Object.hasOwn(each, id) && each[id].notIn?.length ? { notIn: each[id].notIn } : null);
  let now = base;
  for (const play of plays) {
    const { next, why, how } = layIn(now, play, Object.hasOwn(each, play.id) ? inLetters(own, each[play.id]) : forAll);
    if (why) left.push({ id: play.id, why }); else { now = next; pictures.push(...how); }
    yield;
  }
  if (pictures.length) laid.set(now.body, { own, pictures });
  // (Said last: the check knows no such field, since no file has it.)
  return { design: now.plays?.some(restsIn) ? { ...now, plays: now.plays.map(play => ({ ...play, ...restsIn(play) })) } : now, left };
}
const laid = new WeakMap();                                    // the body of a design from here -> howLaid
export const howLaid = ({ body }) => laid.get(body) ?? null;

export function laidOver(base, design) {
  if (isBlock(base)) { const laid = laidOver(asDrawing(base), asDrawing({ ...base, plays: design.plays, body: design.body })); return laid && asBlock(base, laid); }
  const { plays, body } = design;
  const more = Object.entries(body.palette).filter(([ch]) => !Object.hasOwn(base.body.palette, ch)), made = passes(base), own = { made, floats: floatsIn(base, made) };
  if (!more.every(([ch, color]) => ch.length === 1 && PICTURE_LETTERS.includes(ch) && isColor(color))) return null;
  const room = { ...base, body: { ...base.body, palette: { ...base.body.palette, ...Object.fromEntries(more) } } };
  // (No file says where one rests, so the check knows nothing of it.)
  const skins = base.skins ?? {}, rests = new Map(), bare = plays.map(play => { if (!Array.isArray(play?.notIn)) return play; const { notIn, ...its } = play; rests.set(play.id, notIn); return its; });
  if (![...rests.values()].every(keys => keys.length && new Set(keys).size === keys.length && keys.every(key => typeof key === 'string' && Object.hasOwn(skins, key)))) return null;
  const { found, notes } = readPlays(bare, room.body, takePictures(body)[1], own);
  if (notes.length || !fits(() => spendAll(found))) return null;
  const inSkins = Object.keys(skins).some(key => hasPictures(design.skins?.[key]?.body)), restsIn = ({ id }) => (rests.has(id) ? { notIn: [...rests.get(id)] } : null);
  const next = found.reduce((now, { play, looks }) => withLooks(now, { ...play, ...restsIn(play) }, Object.entries(looks), { inSkins }), room);
  return found.some(({ play }) => unseen(next, play, { ...own, ...restsIn(play) })) || (made && !passes(next)) ? null : next;
}
const hasPictures = body => !!body && Object.values(takePictures(body)[1]).some(looks => Object.keys(looks).length > 0);

// The design without its plays: their looks go, also in its skins, the letters that only those have, and what its skins have
// painted on them.
export function withoutPlays(design) {
  if (isBlock(design)) return asBlock(design, withoutPlays(asDrawing(design)));
  const [body, pictures] = takePictures(design.body);
  if (!design.plays?.length && !Object.keys({ ...pictures.front, ...pictures.side }).length) return design;
  const { plays, ...all } = design, rest = all.skins ? { ...all, skins: Object.fromEntries(Object.entries(all.skins).map(([key, skin]) => [key, unpainted(skin)])) } : all;
  const { palette, ...others } = body, used = lettersIn({ ...rest, body: others });
  return { ...rest, body: { ...body, palette: Object.fromEntries(Object.entries(palette).filter(([ch]) => !PICTURE_LETTERS.includes(ch) || used.has(ch))) } };
}
function unpainted(skin) {
  const all = Object.entries(skin.ink?.drawings ?? {}), left = all.filter(([key]) => !isPicture(key.slice(key.indexOf('.') + 1))), [body] = takePictures(skin.body), bare = body === skin.body ? skin : { ...skin, body };
  return left.length < all.length ? { ...bare, ink: { ...skin.ink, drawings: Object.fromEntries(left) } } : bare;
}
// (All characters of all it says. A letter found in a text only is one too many, which does no harm.)
const lettersIn = design => new Set(JSON.stringify(design));

// ---------- what is asked of the design again and again ----------
// (Kept with the design: one of ours stays the same one while its animations come and go.)
const bases = new WeakMap();
function known(base) {
  if (!bases.has(base)) bases.set(base, readBase(base));
  return bases.get(base);
}
function readBase(base) {
  const { body } = base, made = passes(base), used = lettersIn(base), views = new Map();
  // Its letters and limbs with their colors. (A limb whose letter for pictures the drawing has itself has only its color.)
  const limbs = Object.fromEntries(Object.entries(limbColors(body)).filter(([name]) => !used.has(LIMB_LETTERS[name]))), named = { ...body.palette, ...limbs }, forLimbs = new Set(Object.keys(limbs).map(name => LIMB_LETTERS[name]));
  return {
    base, body, made, named, forLimbs,
    floats: floatsIn(base, made), walks: made ? !floatsIn(base, made) : walks(base),
    // The letters of the design by their colors, and those nothing in it uses.
    letters: byColor(base), free: [...PICTURE_LETTERS].filter(ch => !used.has(ch) && !forLimbs.has(ch)),
    // It at rest from there: the squares of its eyes, what is behind those the engine draws, by their squares, and what
    // the painted ones turn into and what the engine shuts its own with.
    standing(view) {
      if (!views.has(view)) {
        const figure = figureOf(base, view), eyes = figure?.parts.eyes.flat() || [];
        views.set(view, { figure, eyes, near: new Map(), trunk: figure && trunkOf(figure, view === 'side' ? body.side : body), behind: eyes.some(q => q.engine) ? atRest(withEyes(base, view, []), view)?.squares ?? new Map() : null, lids: eyes.length ? lidsOf(body, figure, eyes) : [], eyelids: eyes.length ? eyelidsOf(base, view, figure, eyes) : [] });
      }
      return views.get(view);
    },
  };
}
// The same for animations with these letters, and for the pictures drawn in them where its body is in each (looked).
function inLetters(own, { colors = {}, follows = {}, notIn }) {
  const { named } = own, seen = new Map(), views = new Map(), followed = ch => (Object.hasOwn(follows, ch) && Object.hasOwn(named, follows[ch]) ? follows[ch] : null);
  return {
    ...own, colors, followed, notIn,
    // What a letter of the pictures looks like in this design.
    colorOf(ch) { if (!seen.has(ch)) seen.set(ch, solid(named[followed(ch)] ?? colors[ch])); return seen.get(ch); },
    standing(view) { if (!views.has(view)) views.set(view, { ...own.standing(view), looked: new Map() }); return views.get(view); },
  };
}
// The letters its painted eyes are drawn as while they shut or look aside: { ch, from: the squares of the eyes that turn into
// it, back: a square at rest with that letter, none for an eyelid in a color of its own, skin: whether it goes with the face
// (isSkin) }. Where one of them lies against an eye at rest, only those that do: the line that stays of a shut eye isn't what
// is behind it.
function lidsOf({ palette, eyes: { closed, gaze } }, figure, eyes) {
  const its = eyes.filter(q => !q.engine && /^@.$/u.test(q.tag)), painted = new Set(its.map(q => q.tag[1])), others = [...figure.squares.values()].filter(q => !eyes.includes(q)), out = new Map();
  const against = q => eyes.some(eye => Math.abs(eye.c - q.c) <= 1 && Math.abs(eye.r - q.r) <= 1), face = most(around(eyes, eyes), q => figure.squares.get(squareOf(q.c, q.r)))?.color;
  for (const swap of [closed, gaze?.left, gaze?.right]) {
    const all = [...new Set(its.map(q => swap?.[q.tag[1]]))].filter(ch => ch && !painted.has(ch)).map(ch => {
      const same = others.filter(q => q.tag === `@${ch}`), near = same.find(against);
      const from = its.filter(q => swap[q.tag[1]] === ch);
      return { ch, from, back: near ?? same[0], near: !!near, skin: !!face && !!palette[ch] && isSkin(solid(palette[ch]), face, from.map(q => q.color)) };
    });
    for (const one of all) if (one.near || !all.some(({ near }) => near)) out.set(one.ch, one);
  }
  return [...out.values()];
}
// Whether a lid is the skin of the face around an eye: that color, or a shade of it. If not it is another one on purpose:
// nothing like the face (a mask, eye shadow), or more like the eye (the dark line that stays of it).
const isSkin = (lid, face, eye) => farApart(toLab(lid), toLab(face)) < ALIKE && eye.every(color => apart(lid, face) <= apart(lid, color));
// The lids of the eyes the engine draws, one after the other: { near: the squares around that eye (around the painted one
// too, where it lies in the middle of its white), face: the color most of them have, as: "@" for a lid in that color, "@~"
// for a shade of it, as the rig names those }. null for one that doesn't go with the face. (One without a lid shuts to a
// line in its own color. Where that is the very color of the face, nothing is seen of it: a dark eye in dark feathers.)
function eyelidsOf(base, view, { squares, lies, parts }, eyes) {
  const def = { ...base.body.eyes, ...(view === 'side' && base.body.side.eye) }, { style = 'pupil', iris, white = '#FFFFFF' } = def, look = lookFor(base);
  const tag = style === 'notch' ? 'C' : def.lid ?? (style === 'block' ? 'C' : iris ?? 'E'), hex = one => solid(colorOfTag(one, 0, 0, 0, look));
  if (style === 'pupil') return [];
  const lid = hex(tag), colors = [iris ?? (style === 'block' ? '#1A1A1A' : 'E'), ...(style === 'notch' ? [] : [white])].map(hex), shade = tag === 'C' || tag[1] === '~';
  return lies.map(own => {
    const its = q => own.has(squareOf(q.c, q.r)), close = around(eyes.filter(its), eyes), near = close.length ? close : around(parts.eyes.find(eye => eye.some(its)) || [], eyes);
    const lying = q => squares.get(squareOf(q.c, q.r)), main = most(near, lying)?.color, isFace = color => !!color && (shade || isSkin(lid, color, colors));
    // On a small one, hair, brows and a beard can take up more of what is around an eye than its face does. Its face is then
    // what the lid is a darker shade of. (A brow or a line in the lid's very color is no face, nor is a mouth or hair that is
    // darker than a lid in a color of its own.)
    const lit = color => isFace(color) && lightness(lid) < lightness(color);
    const skin = isFace(main) ? near : near.filter(q => lit(lying(q)?.color)), face = most(skin, lying)?.color;
    return face ? { near: skin, face, as: lightness(lid) < lightness(face) ? '@~' : '@' } : null;
  });
}
// The squares around these, also at a corner, without those of any eye: { c, r }.
function around(squares, eyes) {
  const its = new Set(eyes.map(q => squareOf(q.c, q.r))), beside = squares.flatMap(({ c, r }) => [-1, 0, 1].flatMap(dr => [-1, 0, 1].map(dc => [squareOf(c + dc, r + dr), { c: c + dc, r: r + dr }])));
  return [...new Map(beside).entries()].filter(([at]) => !its.has(at)).map(([, q]) => q);
}
// What `of` gives for the first of those squares that have the color most of them have. of: a square -> { color, … } or
// undefined.
function most(squares, of) {
  const count = new Map();
  for (const q of squares) { const one = of(q); if (one) count.set(one.color, { one, n: (count.get(one.color)?.n ?? 0) + 1 }); }
  return [...count.values()].reduce((best, all) => (all.n > best.n ? all : best), { n: 0 }).one;
}
const floatsIn = (base, made) => (made ? kindOf(base.body) === 'floats' : airborne(base));
// Whether the check has nothing to say about it: that's one a person made, as it is saved.
const passes = design => fits(() => !cleanDesign(design).notes.length);
// What `ask` gives, or false when the check won't go on because it is too much.
function fits(ask) {
  try { return ask(); } catch (e) { if (e instanceof DesignError) return false; throw e; }
}

// Color -> the letter a square of that color gets. None that something else is drawn for now and then (eyes that shut, a
// light that flickers, a hat that comes off, what moves change), and none that can hardly be seen. Of several one that
// isn't see-through, and of those the one that most of its main drawings is made of.
function byColor(design) {
  const { body } = design, changes = drawnAs(body), look = lookFor(design), all = [body.art, body.side?.art].flatMap(art => art || []).join(''), out = new Map();
  const letters = Object.keys(body.palette).filter(ch => changes(ch).length === 1 && !MOVE_LETTERS.has(ch) && look.faintest(`@${ch}`) >= SEEN);
  const ranked = letters.map(ch => ({ ch, color: solid(body.palette[ch]), clear: opaque(body.palette[ch]) < 255, count: all.split(ch).length })).sort((a, b) => a.clear - b.clear || b.count - a.count);
  for (const { ch, color } of ranked) if (!out.has(color)) out.set(color, ch);
  return out;
}
const solid = color => color.slice(0, 7).toLowerCase();

// ---------- one of them ----------
// { next: the design with it, how: its pictures as in howLaid } or { why }.
function layIn(now, { name, pictures, ...rest }, own) {
  const { id, as, view } = rest, main = mainOf(own.base, view), h = pictures[0].art.length, w = pictures[0].art[0].length;
  if (now.plays?.some(one => one.id === id)) return { why: 'room' };
  if ((as === 'walk' && !own.walks) || (as === 'fly' && !own.floats)) return { why: 'kind' };
  if ((as === 'travel' && own.floats) || (as === 'hop' && (own.floats || !own.walks || walkStyle(own.base) === 'fly'))) return { why: 'kind' };
  if (['win', 'lose', 'fight'].includes(as) && !possible(own.base, 'fight.duel')) return { why: 'kind' };
  if (as === 'pointer' && !possible(own.base, 'pointer')) return { why: 'kind' };
  if (!main || w % 2 !== main[0].length % 2 || (as === 'fly' && (w !== main[0].length || h !== main.length))) return { why: 'size' };
  // Its looks by their names, each picture once, with the letters they came with for now.
  const looks = new Map(), names = new Map(), nothing = { arms: false, legs: [], hanging: false, ...(view === 'side' && { tail: false }) }, steps = [];
  for (const { art, ms, head } of pictures) {
    const same = JSON.stringify([art, head]);
    if (!names.has(same)) { names.set(same, `${id}-${names.size}`); looks.set(names.get(same), { art, ...nothing, ...(head && { head }) }); }
    steps.push([names.get(same), ms]);
  }
  const play = { id, label: name, ...rest, steps }, why = tooMuch(withLooks(now, play, looks), own);
  if (why) return { why };
  // As it was painted it already shows whether it can be seen and drawn. Only then is looked where its body is in each
  // picture, which takes longer.
  const painted = laidIn(now, play, looks, own), not = painted && unseen(painted, play, own);
  if (not) return { why: not };
  const lies = new Map([...looks].map(([name, { art }]) => [name, movedIn(art, rest, own)]));
  for (const [name, look] of looks) Object.assign(look, saysOf(look, rest, own, lies.get(name)));
  // With its own eyes when they are in all pictures and the engine draws them there as they were painted, else without.
  const moved = eyesIn(looks, play, own, lies), alive = moved && laidIn(now, play, looks, own, moved);
  const next = alive && isDrawn(alive, play, looks, own) ? alive : laidIn(now, play, looks, own), gone = next ? unseen(next, play, own) : 'room';
  if (gone || (own.made && !passes(next))) return { why: gone || 'room' };
  const { figure } = own.standing(view), how = figure ? [...looks].map(([name, { art }]) => ({ view, name, corner: cornerOf(art, rest, figure), lies: lies.get(name), eyes: next === alive ? moved.get(name) : null })) : [];
  return { next, how };
}
function withLooks({ body, ...now }, play, looks, { palette = body.palette, inSkins = false } = {}) {
  const side = play.view === 'side', more = Object.fromEntries(looks), withMore = body => { const variants = { ...(side ? body.side : body).variants, ...more }; return { ...body, ...(side ? { side: { ...body.side, variants } } : { variants }) }; };
  // (The looks of a skin take the place of the design's: outfitOf in skins.js.)
  const skins = inSkins && now.skins && Object.fromEntries(Object.entries(now.skins).map(([key, skin]) => [key, looksIn(skin, play) ? { ...skin, body: withMore(skin.body) } : skin]));
  return { ...now, ...(skins && { skins }), plays: [...(now.plays || []), play], body: { ...withMore(body), palette } };
}
const looksIn = ({ body }, { view }) => (view === 'side' ? body?.side : body)?.variants;

// Where a square of a picture lies when that stands as the companion does: its lowest row where the lowest square of it is.
// (Flying it is drawn in place of the main drawing: there it lies as that does.)
const cornerOf = (art, { as }, { lowest, rig }) => [-Math.floor(art[0].length / 2), (as === 'fly' ? rig.bottom : lowest) - art.length + 1];

// ---------- where its body is in a picture ----------
// The squares of its body at rest, without its limbs and what hangs from it: those go their own way in a picture. In parts:
// { all, head: what lies above the row its clothes begin on, body: the rest of it, crown: the row of its head a hat sits on },
// each { n: how many, squares, runs: the same as runsOf gives them, box: their first and last column and row }. over: the places
// above its crown where nothing is at rest, { squares }. Its eyes go their own way too, but stay on it: they are EYE and no
// color, and a color only they have (eyes) says nothing where they went.
function trunkOf({ squares, parts: { eyes, ...limbs }, rig }, main) {
  const its = new Set(Object.values(limbs).flat(2)), seen = new Set(eyes.flat()), all = [...squares.values()].filter(q => !its.has(q)), others = new Set(all.filter(q => !seen.has(q)).map(q => q.color));
  const part = is => {
    const list = all.filter(is), [cs, rs] = [list.map(q => q.c), list.map(q => q.r)], box = [Math.min(...cs), Math.max(...cs), Math.min(...rs), Math.max(...rs)], [left, right, top, low] = box;
    const rows = list.length ? Array.from({ length: low - top + 1 }, () => Array(right - left + 1).fill('.')) : [];
    for (const q of list) rows[q.r - top][q.c - left] = seen.has(q) ? EYE : q.color;
    return { n: list.length, squares: list, runs: runsOf(rows, [left, top], color => color), box };
  };
  const { cols: [first, last], top = 0 } = headOf(main), crown = part(q => q.r === rig.top + top && q.c >= rig.L0 + first && q.c <= rig.L0 + last);
  const over = { squares: crown.squares.flatMap(({ c, r }) => Array.from({ length: NECK }, (_, i) => ({ c, r: r - 1 - i }))).filter(q => !squares.has(squareOf(q.c, q.r))) };
  return { all: part(() => true), head: part(q => q.r < rig.ar), body: part(q => q.r >= rig.ar), crown, over, eyes: new Set([...seen].map(q => q.color).filter(color => !others.has(color))) };
}

// How far its body and its head lie in a picture from where they are at rest: { body, head }, each [columns, rows]. In a hop
// or a lean to one side both went the same way; where it nods, or holds its head to one side, each has a way of its own.
// null where it isn't as it stands (it lies curled up, or is another shape altogether): nobody can say. A picture that is
// there twice, also in another animation, is looked at once.
function movedIn(art, { as, view }, own) {
  const { figure, trunk, looked } = own.standing(view), its = [as === 'fly', ...art].join();
  if (!looked.has(its)) looked.set(its, trunk?.all.n ? partsIn(pictureOf(art, cornerOf(art, { as }, figure), own, trunk.eyes), trunk) : null);
  return looked.get(its);
}
function partsIn(picture, { all, head, body, crown, over }) {
  const whole = placeOf(all, picture);
  if (whole.fit < all.n * ENOUGH) return null;
  // (Its head is never far from what is under it. It takes more than an arm in front of its body, or a few squares in another
  // color, to say that they went apart.)
  const alone = part => { const { by, fit, here } = placeOf(part, picture, whole.by, NECK); return fit - here > part.n * APART ? by : whole.by; }, went = { body: alone(body), head: alone(head) };
  // (In a low heap half of it can be found, with its head above that, where there is nothing a hat could sit on, or inside it,
  // where a hat would sink in. All of it in its own colors, with something on its head, is no heap.)
  const half = crown.n / 2, inside = whole.fit < all.n * SURE && drawnAt(over, picture, went.head) >= Math.max(1, half);
  return inside || drawnAt(crown, picture, went.head) < half ? null : went;
}
// (For ENOUGH, SURE and APART, all of it in other colors is 1, as it is 2.)
const ENOUGH = 0.75, SURE = 1.5, NECK = 4, APART = 0.15;

// A picture where it stands: { runs, box } as above, with EYE for the squares of its eyes, and has: whether there is a square.
function pictureOf(art, [left, top], { colorOf }, eyes) {
  const keyOf = ch => { const color = colorOf(ch); return eyes.has(color) ? EYE : color; };
  return { runs: runsOf(art, [left, top], keyOf), box: [left, left + art[0].length - 1, top, top + art.length - 1], has: (c, r) => (art[r - top]?.[c - left] ?? '.') !== '.' };
}
const drawnAt = ({ squares }, picture, [c, r]) => squares.filter(q => picture.has(q.c + c, q.r + r)).length;
// Rows of squares ("." is none) as runs, those of one color beside each other: color -> row -> [first, last, first, last, …].
// For ALL those of any color. (Two that touch say the same as one, so letters with the same color need no care.)
const ALL = 'all', EYE = 'eye';
function runsOf(rows, [left, top], keyOf) {
  const out = new Map(), put = (color, y, from, to) => {
    if (!out.has(color)) out.set(color, new Map());
    const its = out.get(color);
    if (!its.has(y + top)) its.set(y + top, []);
    its.get(y + top).push(from + left, to + left);
  };
  rows.forEach((row, y) => {
    for (let x = 0, end, begun = 0; x < row.length; x = end) {
      for (end = x + 1; end < row.length && row[end] === row[x]; end++);
      if (row[x] !== '.') put(keyOf(row[x]), y, x, end - 1);
      if (row[x] === '.') begun = end; else if (end === row.length || row[end] === '.') put(ALL, y, begun, end - 1);
    }
  });
  return out;
}

// Where some squares of it lie in a picture, at most `far` columns and rows from a place: { by, fit, here: the fit at that
// place }. That is where the most of them have their own color again, or have any, so it is found in other colors too; of
// several the nearest, and of those the highest, then the one furthest left.
function placeOf(part, picture, [c0, r0] = [0, 0], far = LIMITS.side) {
  if (!part.n) return { by: [c0, r0], fit: 0, here: 0 };
  // (No further than until half of it is outside.)
  const reach = (i, from) => { const { box } = part, half = (box[i + 1] - box[i] + 1) >> 1; return [Math.max(picture.box[i] - box[i] - half, from - far), Math.min(picture.box[i + 1] - box[i + 1] + half, from + far)]; };
  const [left, right] = reach(0, c0), [high, low] = reach(2, r0), fitAt = fitsOf(part, picture, Math.min(high, r0), Math.max(low, r0)), here = fitAt(c0, r0);
  let by = [c0, r0], fit = here, way = 0;
  for (let r = high; r <= low; r++) for (let c = left; c <= right; c++) {
    const now = fitAt(c, r), its = (c - c0) ** 2 + (r - r0) ** 2;
    if (now > fit || (now === fit && its < way)) { by = [c, r]; fit = now; way = its; }
  }
  return { by, fit, here };
}
// What every place counts, moved by `from` to `to` rows and any number of columns: a function (columns, rows). A square counts once
// on any color and twice on its own, one of its eyes twice on any, and one whose color the picture has twice on an eye.
//
// Not looked at square by square, which takes a few milliseconds for a large picture, but by the runs of a color in each row.
// How many squares two runs share grows by one a column while one is moved over the other, then stays, then shrinks by one:
// written down as changes of how it grows, those are four, however long the runs are. All pairs go into one table, and
// adding up each of its rows twice gives what the places count.
function fitsOf(part, picture, from, to) {
  const first = picture.box[0] - part.box[1], wide = picture.box[1] - part.box[0] - first + 3, table = new Int32Array(wide * (to - from + 1));
  const add = (color, on) => {
    const rows = picture.runs.get(on);
    if (rows) for (const [r, its] of part.runs.get(color) ?? []) for (let by = from, at = -first; by <= to; by++, at += wide) {
      const row = rows.get(r + by);
      if (row) for (let k = 0; k < its.length; k += 2) for (let i = 0; i < row.length; i += 2) {
        const a = its[k], b = its[k + 1], c = at + row[i], d = at + row[i + 1];
        table[c - b]++; table[d - b + 1]--; table[c - a + 1]--; table[d - a + 2]++;
      }
    }
  };
  add(ALL, ALL);
  add(EYE, ALL);
  for (const color of part.runs.keys()) if (color !== ALL && color !== EYE && picture.runs.has(color)) { add(color, color); add(color, EYE); }
  for (let row = 0; row < table.length; row += wide) for (let time = 0; time < 2; time++) for (let i = 1; i < wide; i++) table[row + i] += table[row + i - 1];
  return (c, r) => (c < first || c >= first + wide ? 0 : table[(r - from) * wide + c - first]);
}

// What a picture says of that for the engine (placeIn in play-pictures.js): { moved: how far its body went, head: where its
// head is }, each only where it isn't as at rest, or doesn't go with the body. Where nobody can say, its head is where a hat
// has to sit: on top of all that is drawn. A head that somebody marked stays.
function saysOf({ art, head: marked }, { as, view }, own, lies) {
  const { figure } = own.standing(view), says = lies?.body.some(Boolean) ? { moved: lies.body } : {};
  if (!figure || marked || (lies && String(lies.head) === String(lies.body))) return says;
  const { cols: [first, last], top = 0 } = headOf(view === 'side' ? own.body.side : own.body), wide = last - first, [left, high] = cornerOf(art, { as }, figure), at = ([c, r]) => ({ cols: [c, c + wide].map(col => clamp(col, 0, art[0].length - 1)), top: Math.max(0, r) });
  if (lies) return { ...says, head: at([first + figure.rig.L0 + lies.head[0] - left, top + figure.rig.top + lies.head[1] - high]) };
  const row = art.findIndex(line => /[^.]/.test(line)), rows = art.slice(row, row + 2), from = Math.min(...rows.map(line => line.search(/[^.]|$/))), to = Math.max(...rows.map(line => line.search(/\.*$/))) - 1;
  return { ...says, head: at([Math.round((from + to - wide) / 2), row]) };
}

// How far its eyes were moved in each look, by its name: [columns, rows]. Or null: it has none, or they aren't in all of
// them. They are there when each square of them, all moved alike, has the color it has at rest. The place counts that is the
// nearest to where they are on its head as it lies in that picture, so in a hop they aren't taken for a white hair.
const FAR = 3, AWAY = Array.from({ length: 2 * FAR + 1 }, (_, i) => i - FAR), STEPS = AWAY.flatMap(r => AWAY.map(c => [c, r])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
function eyesIn(looks, play, own, lies) {
  const { figure, eyes } = own.standing(play.view), out = new Map();
  if (!eyes.length) return null;
  for (const [name, { art }] of looks) {
    const [bc, br] = lies.get(name)?.head ?? [0, 0];
    const [left, top] = cornerOf(art, play, figure).map((at, i) => at - [bc, br][i]);
    const step = STEPS.find(([dc, dr]) => eyes.every(q => { const ch = art[q.r + dr - top]?.[q.c + dc - left] ?? '.'; return ch !== '.' && own.colorOf(ch) === q.color; }));
    if (!step) return null;
    out.set(name, [step[0] + bc, step[1] + br]);
  }
  return out;
}

// The design with these looks in letters of its own, or null when there are none left for their colors. moved: how far the
// eyes are moved in each; they are cut out and drawn by the engine, or, painted ones, get the letters that shut. Without
// it what is painted stays as it is.
function laidIn(now, play, looks, own, moved) {
  const palette = { ...now.body.palette }, letterFor = newLetters(palette, own), given = new Map(), out = new Map(), engine = own.body.eyes.style !== 'none';
  // (A square that shows a letter of the drawing gets that one, whatever else has its color, and one of a limb that limb's.)
  const letterAs = name => { if (name.length === 1) return name; palette[LIMB_LETTERS[name]] = own.named[name]; return LIMB_LETTERS[name]; };
  const letterOf = ({ tag, color }) => (tag[0] === '@' && Object.hasOwn(own.named, tag.slice(1)) ? letterAs(tag.slice(1)) : letterFor(color));
  const letterOn = ch => { if (!given.has(ch)) given.set(ch, ch === '.' ? ch : own.followed(ch) ? letterAs(own.followed(ch)) : letterFor(own.colors[ch])); return given.get(ch); };
  for (const [name, look] of looks) {
    const { eyes, squares, lids = [], eyelids = [] } = moved ? cutOut(look.art, play, own, moved.get(name)) : { eyes: [] };
    const rows = look.art.map((row, r) => [...row].map((ch, c) => { const other = squares?.get(squareOf(c, r)) ?? ch; return typeof other === 'string' ? letterOn(other) : letterOf(other); }));
    const shut = Object.fromEntries(lids.map(([ch, other]) => [ch, letterOn(other)]));
    if ([...rows.flat(), ...Object.values(shut)].includes(undefined)) return null;
    out.set(name, { ...look, art: rows.map(row => row.join('')), ...(engine && { eyes }), ...(lids.length && { lids: shut }), ...(eyelids.some(Boolean) && { eyelids: eyelids.map(one => (one ? one.as + letterOn(one.ch) : '')) }) });
  }
  return withLooks(now, play, out, { palette, inSkins: !!own.notIn });
}

// What lies where its eyes were found in a picture: { eyes: where the engine draws them, squares, lids, eyelids }. squares:
// a Map from a square of the picture (squareOf) to what comes there: a square of the drawing, or a letter of the picture
// ("." for nothing). For a painted eye that is its own square, and for one of the engine's what shows there while it shuts
// (underEye). lids: [the letter a painted eye turns into for a while, the picture's letter for it], where that is another
// color: the one that letter has in the picture, or if it goes with the face and has none, that of the face.
// eyelids: what each of the engine's eyes shuts with, { as, ch: the picture's letter of the face around it }, null where the
// face is as it is at rest or its lid doesn't go with it.
function cutOut(art, play, own, [dc, dr]) {
  const { figure, eyes, behind, lids, eyelids } = own.standing(play.view), [left, top] = cornerOf(art, play, figure), main = mainOf(own.base, play.view);
  const inPicture = ({ c, r }) => art[r + dr - top]?.[c + dc - left] ?? '.', { behind: under, face, inInk } = underEye(own, play.view, inPicture);
  return {
    eyes: eyePlaces(own.body, play.view).map(([c, r]) => [c - Math.floor(main[0].length / 2) + dc - left, r + figure.rig.bottom - main.length + 1 + dr - top]),
    squares: new Map(eyes.map(q => [squareOf(q.c + dc - left, q.r + dr - top), q.engine ? under([q], behind.get(squareOf(q.c, q.r))) : q])),
    lids: lids.flatMap(({ ch, from, back, skin }) => { const its = back ? under(from, back) : '.', now = typeof its === 'string' && its !== '.' ? its : !back || skin ? face() : '.'; return now !== '.' ? [[ch, now]] : []; }),
    eyelids: eyelids.map(lid => { const now = lid && most(lid.near, inInk); return now && now.color !== lid.face ? { as: lid.as, ch: now.ch } : null; }),
  };
}
// What is under an eye in a picture, whose colors can be others than those at rest: the color it has where the companion at
// rest shows the same letter as behind that eye, nearest to it first, so a pattern goes along with the eyes; where it has
// none, the one most squares around the eyes have. inPicture: a square at rest -> the letter the picture has there.
//   behind(from, back)  from: squares of the eye, back: what is there at rest without it. Gives back, where it has the same
//                       color as in the picture (its own letter goes along with every skin) or is a part of the eye (a
//                       painted white around the engine's; one that lies under it only while the face is as at rest), a
//                       letter of the picture, or "."
//   face()              the letter most squares around the eyes have, where they have another color than at rest
//   inInk(q)            { ch, color } of a square, or undefined where the picture has nothing
function underEye({ standing, colorOf }, view, inPicture) {
  const { figure, eyes, near: known } = standing(view), its = new Set(eyes.map(q => squareOf(q.c, q.r))), painted = new Set(eyes.filter(q => !q.engine).map(q => q.tag)), rest = [...figure.squares.values()].filter(q => !its.has(squareOf(q.c, q.r)));
  const near = around(eyes, eyes), inInk = q => { const ch = inPicture(q); return ch === '.' ? undefined : { ch, color: colorOf(ch) }; };
  // The color most squares around the eyes have at rest, and the letter most have in the picture.
  const face = most(near, q => figure.squares.get(squareOf(q.c, q.r)))?.color, ink = most(near, inInk), changed = !!ink && ink.color !== face;
  // The squares at rest with that tag, those nearest to an eye first. (The same for every picture.)
  const nearest = (from, tag) => {
    const which = `${tag} ${from.map(q => squareOf(q.c, q.r))}`, far = q => Math.min(...from.map(eye => Math.hypot(q.c - eye.c, q.r - eye.r)));
    if (!known.has(which)) known.set(which, rest.filter(q => q.tag === tag).map(q => ({ q, by: far(q) })).sort((a, b) => a.by - b.by).map(({ q }) => q));
    return known.get(which);
  };
  const others = new Set(rest.map(q => q.tag)), stays = ({ tag }) => painted.has(tag) || (!changed && !others.has(tag));
  return {
    behind(from, back) {
      if (!back) return '.';
      if (stays(back)) return back;
      const same = nearest(from, back.tag).find(q => inPicture(q) !== '.'), now = same ? inInk(same) : ink;
      return now?.color === back.color ? back : now?.ch ?? '.';
    },
    face: () => (changed ? ink.ch : '.'),
    inInk,
  };
}

// Gives colors their letters: the design's, else one that is in this palette already for another picture, else a free one,
// which goes into the palette. undefined: there is none left.
function newLetters(palette, { body, letters, free, forLimbs }) {
  const added = new Map(Object.entries(palette).filter(([ch]) => !Object.hasOwn(body.palette, ch) && !forLimbs.has(ch)).map(([ch, color]) => [solid(color), ch])), left = free.slice(added.size);
  return color => {
    const known = letters.get(solid(color)) || added.get(solid(color));
    if (known || !left.length) return known;
    const ch = left.shift();
    palette[ch] = color;
    added.set(solid(color), ch);
    return ch;
  };
}

// Whether the engine draws each look as the picture was given, with the eyes looking straight ahead.
function isDrawn(design, { view }, looks, own) {
  if (!own.standing(view).eyes.some(q => q.engine)) return true;
  const { design: still, pose } = standsAtRest(design, view), look = lookFor(design);
  return [...looks].every(([variant, { art }]) => {
    const rig = buildCompanion(still, { ...pose, variant, bw: art[0].length, bh: art.length }, 0), squares = laidFlat(rig, look), left = -Math.floor(art[0].length / 2), top = rig.bottom - art.length + 1;
    return art.every((row, r) => [...row].every((ch, c) => squares.get(squareOf(c + left, r + top))?.color === (ch === '.' ? undefined : own.colorOf(ch))));
  });
}

// ---------- whether it fits ----------
// Why the last play of a design is too much beside the others, as far as its pictures say, or null.
function tooMuch(design, { made, floats, colors }) {
  const { found, notes } = readPlays(design.plays, ...takePictures(design.body), { made, floats }, colors);
  if (notes.length) return notes[0].code === 'limit' ? 'room' : 'empty';
  return fits(() => spendAll(found)) ? null : 'room';
}
// These plays as the check reads them for a body, each with its looks ({ play, looks }), and what it has to say.
function readPlays(plays, body, pictures, { made, floats }, colors = {}) {
  const c = begin(made);
  c.colors = new Map([...Object.entries(colors), ...colorsOf(body)]);
  // (One of ours without legs that doesn't float walks: for the check it has legs of no length.)
  return { found: cleanPlays(plays, pictures, floats || made ? body : { ...body, legs: { ...body.legs, length: 0 } }, c), notes: c.notes };
}
// Whether their pictures are no more than there may be of drawings. (Throws where they are: fits.)
function spendAll(found) {
  const all = begin(true);
  for (const { looks } of found) for (const { art } of Object.values(looks)) spend(art.length * art[0].length, all);
  return true;
}
// Why that play can't be seen in it, in itself or in a skin of its own, or is too much to draw, or null.
function unseen(design, play, { made, notIn = [] }) {
  const [body, pictures] = takePictures(design.body), c = begin(made), one = { play, looks: Object.fromEntries(play.steps.map(([look]) => [look, pictures[play.view][look]])) };
  c.colors = colorsOf(body);
  c.free = true;                       // (how much there is to read of it all is asked once, at the end)
  const everywhere = squaresIn => [null, ...Object.keys(design.skins || {})].every(key => {
    // (It doesn't play in one it rests in, nor where a skin has looks of its own without the pictures.)
    const skin = key ? design.skins[key] : {}, looks = looksIn(skin, play), look = key ? lookFor(design, key) : lookFor(design), worn = look.design || design;
    return notIn.includes(key) || (!!looks && !Object.hasOwn(looks, play.steps[0][0])) || drawn(squaresIn(worn, skin), staysSeen(worn.body, look), worn.body, c)(one);
  });
  if (!everywhere(() => () => 0)) return 'empty';
  return everywhere(({ body: figure, items }, { extra }) => countSquares(figure, { base: body, shapes: design.shapes, extra, items }, c).picture) ? null : 'room';
}
