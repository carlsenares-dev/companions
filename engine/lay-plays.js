// Lays the animations a person drew into a companion's design, so the engine can play them (plays.js): each picture
// becomes a look, with the engine's eyes back in it where they can be found, and with its colors as letters of the design.
//
//   layPlays(design, plays, { colors, follows })  → { design, left }
//
//   plays    clean ones (cleanPlay in own-file.js), only those that are to play, those that matter most first
//   colors   letter -> "#rrggbb", of all letters in their pictures
//   follows  letter -> the letter of the design it was drawn as, or the name of the limb (standing.js), for those that have
//            one. Without that letter or limb in the design it counts for nothing
//   design   a new one, with "plays" and their looks as play-pictures.js tells it. The one given isn't changed. If that one
//            has plays, those, their looks and the colors only they have go first, so laying the same in again gives the
//            same. Without anything to lay in or to take out it is the one given
//   left     [{ id, why }], those that can't play with this body. Nothing of them is in the design. why:
//              kind   a walk for one that floats, flying for one that doesn't
//              size   its pictures are wide in odd and the main drawing of that view in even, or the other way round;
//                     flying they aren't as large as it; or it has no drawing for that view, or none at all (Clawd)
//              empty  too little to see in a picture, also with its eyes shut and in each skin of its own
//              room   too many of them, too many looks, letters or drawings, or too many squares in one frame; or there is
//                     one with that id. Each is asked for beside those before it in the list that are in, so a smaller one
//                     after it can still fit
//
// What fits is asked of the check (design-check.js). For a companion that somebody made it has to take the whole design
// without a word. One of ours, or a player's, isn't put through it, since it has fields the check doesn't let anybody
// have: there the same questions are asked of the pictures alone, and its own drawings count for nothing. But its looks
// count, since there is one limit for all of a view: Medusa has 38 from the front, which leaves room for 10 pictures.
//
// Pure: nothing from the browser. (Skins with drawings of their own don't get the pictures: there these don't play.)

import { limbColors } from './arms.js';
import { atRest, laidFlat, mainOf, squareOf, standsAtRest } from './at-rest.js';
import { airborne } from './catalog.js';
import { ALIKE, apart, farApart, lightness, opaque, toLab } from './color.js';
import { DesignError, MOVE_LETTERS, begin, cleanDesign, cleanPlays, colorsOf, countSquares, drawn, drawnAs, kindOf, spend, staysSeen, takePictures } from './design-check.js';
import { SEEN } from './clickable.js';
import { colorOf as colorOfTag } from './pixels.js';
import { LIMB_LETTERS, PICTURE_LETTERS } from './play-pictures.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';
import { eyePlaces, figureOf, withEyes } from './standing.js';

export function layPlays(design, plays, { colors = {}, follows = {} } = {}) {
  if (design.body.kind !== 'art') return { design, left: plays.map(({ id }) => ({ id, why: 'size' })) };
  const base = withoutPlays(design), left = [];
  if (!plays.length) return { design: base, left };
  const own = known(base, colors, follows);
  let now = base;
  for (const play of plays) {
    const { next, why } = layIn(now, play, own);
    if (why) left.push({ id: play.id, why }); else now = next;
  }
  return { design: now, left };
}

// The design without its plays: their looks go, and the letters that only those have.
function withoutPlays(design) {
  const [body, pictures] = takePictures(design.body);
  if (!design.plays?.length && !Object.keys({ ...pictures.front, ...pictures.side }).length) return design;
  const { plays, ...rest } = design, { palette, ...others } = body, used = lettersIn({ ...rest, body: others });
  return { ...rest, body: { ...body, palette: Object.fromEntries(Object.entries(palette).filter(([ch]) => !PICTURE_LETTERS.includes(ch) || used.has(ch))) } };
}
// (All characters of all it says. A letter found in a text only is one too many, which does no harm.)
const lettersIn = design => new Set(JSON.stringify(design));

// ---------- what is asked of the design again and again ----------
function known(base, colors, follows) {
  const { body } = base, made = passes(base), used = lettersIn(base), views = new Map(), seen = new Map();
  // Its letters and limbs with their colors. (A limb whose letter for pictures the drawing has itself has only its color.)
  const limbs = Object.fromEntries(Object.entries(limbColors(body)).filter(([name]) => !used.has(LIMB_LETTERS[name]))), named = { ...body.palette, ...limbs }, forLimbs = new Set(Object.keys(limbs).map(name => LIMB_LETTERS[name]));
  const followed = ch => (Object.hasOwn(follows, ch) && Object.hasOwn(named, follows[ch]) ? follows[ch] : null);
  return {
    base, body, colors, made, followed, named, forLimbs,
    floats: made ? kindOf(body) === 'floats' : airborne(base),
    // The letters of the design by their colors, and those nothing in it uses.
    letters: byColor(base), free: [...PICTURE_LETTERS].filter(ch => !used.has(ch) && !forLimbs.has(ch)),
    // What a letter of the pictures looks like in this design.
    colorOf(ch) { if (!seen.has(ch)) seen.set(ch, solid(named[followed(ch)] ?? colors[ch])); return seen.get(ch); },
    // It at rest from there: the squares of its eyes, what is behind those the engine draws, by their squares, and what
    // the painted ones turn into and what the engine shuts its own with.
    standing(view) {
      if (!views.has(view)) {
        const figure = figureOf(base, view), eyes = figure?.parts.eyes.flat() || [];
        views.set(view, { figure, eyes, trunk: figure && trunkOf(figure), behind: eyes.some(q => q.engine) ? atRest(withEyes(base, view, []), view)?.squares ?? new Map() : null, lids: eyes.length ? lidsOf(body, figure, eyes) : [], eyelids: eyes.length ? eyelidsOf(base, view, figure, eyes) : [] });
      }
      return views.get(view);
    },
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
    const its = q => own.has(squareOf(q.c, q.r)), close = around(eyes.filter(its), eyes), near = close.length ? close : around(parts.eyes.find(eye => eye.some(its)) || [], eyes), face = most(near, q => squares.get(squareOf(q.c, q.r)))?.color;
    return face && (shade || isSkin(lid, face, colors)) ? { near, face, as: lightness(lid) < lightness(face) ? '@~' : '@' } : null;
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
// { next: the design with it } or { why }.
function layIn(now, { name, pictures, ...rest }, own) {
  const { id, as, view } = rest, main = mainOf(own.base, view), h = pictures[0].art.length, w = pictures[0].art[0].length;
  if (now.plays?.some(one => one.id === id)) return { why: 'room' };
  if ((as === 'walk' && own.floats) || (as === 'fly' && !own.floats)) return { why: 'kind' };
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
  for (const look of looks.values()) { const by = movedIn(look.art, rest, own); if (by) look.moved = by; }
  // With its own eyes when they are in all pictures and the engine draws them there as they were painted, else without.
  const moved = eyesIn(looks, play, own), alive = moved && laidIn(now, play, looks, own, moved);
  const next = alive && isDrawn(alive, play, looks, own) ? alive : laidIn(now, play, looks, own);
  return next ? unseen(next, play, own) || { next } : { why: 'room' };
}
function withLooks({ body, ...now }, play, looks, palette = body.palette) {
  const side = play.view === 'side', variants = { ...(side ? body.side : body).variants, ...Object.fromEntries(looks) };
  return { ...now, plays: [...(now.plays || []), play], body: { ...body, palette, ...(side ? { side: { ...body.side, variants } } : { variants }) } };
}

// Where a square of a picture lies when that stands as the companion does: its lowest row where the lowest square of it is.
// (Flying it is drawn in place of the main drawing: there it lies as that does.)
const cornerOf = (art, { as }, { lowest, rig }) => [-Math.floor(art[0].length / 2), (as === 'fly' ? rig.bottom : lowest) - art.length + 1];

// The squares of its body at rest, without its limbs and what hangs from it: those go their own way in a picture. So do its
// eyes, but they stay on the body: there it has no color.
function trunkOf({ squares, parts: { eyes, ...limbs } }) {
  const its = new Set(Object.values(limbs).flat(2)), seen = new Set(eyes.flat());
  return [...squares.values()].filter(q => !its.has(q)).map(q => (seen.has(q) ? { ...q, color: null } : q));
}
// How far its body lies in a picture from where it is at rest (a hop, a lean to one side): [columns, rows], or null where it
// isn't moved. That is where the most of its squares have their color again, or are drawn at all, so it is found in other
// colors too; of several the nearest. Where hardly anything of it is left (it lies curled up) nobody can say: null.
function movedIn(art, { as, view }, own) {
  const { figure, trunk } = own.standing(view), w = art[0].length, h = art.length;
  if (!trunk?.length) return null;
  const [left, top] = cornerOf(art, { as }, figure), ids = new Map(), idOf = color => { if (!ids.has(color)) ids.set(color, ids.size + 1); return ids.get(color); };
  const inked = Uint16Array.from(art.flatMap(row => [...row].map(ch => (ch === '.' ? 0 : idOf(own.colorOf(ch))))));
  const cs = Int16Array.from(trunk, q => q.c - left), rs = Int16Array.from(trunk, q => q.r - top), its = Uint16Array.from(trunk, q => (q.color ? idOf(q.color) : 0)), n = trunk.length;
  // (A square of the same color counts twice, and one of its eyes on anything. No further than until half of it is outside.)
  const fit = (dc, dr, least) => {
    let sum = 0;
    for (let i = 0; i < n && sum + 2 * (n - i) >= least; i++) {
      const c = cs[i] + dc, r = rs[i] + dr, id = c < 0 || c >= w || r < 0 || r >= h ? 0 : inked[r * w + c];
      if (id) sum += !its[i] || id === its[i] ? 2 : 1;
    }
    return sum;
  };
  const ends = (at, size) => { const lo = Math.min(...at), hi = Math.max(...at), half = (hi - lo + 1) >> 1; return [-lo - half, size - 1 - hi + half]; }, [[c0, c1], [r0, r1]] = [ends(cs, w), ends(rs, h)];
  let best = { sum: fit(0, 0, 0), far: 0, by: null };
  for (let dr = r0; dr <= r1 && best.sum < 2 * n; dr++) for (let dc = c0; dc <= c1; dc++) {
    const sum = fit(dc, dr, best.sum), far = Math.hypot(dc, dr);
    if (sum > best.sum || (sum === best.sum && far < best.far)) best = { sum, far, by: [dc, dr] };
  }
  return best.sum >= n * ENOUGH ? best.by : null;
}
const ENOUGH = 0.75;                                           // (all of it in other colors is 1, as it is 2)

// How far its eyes were moved in each look, by its name: [columns, rows]. Or null: it has none, or they aren't in all of
// them. They are there when each square of them, all moved alike, has the color it has at rest. The place counts that is the
// nearest to where they are on its body as it lies in that picture ("moved"), so in a hop they aren't taken for a white hair.
const FAR = 3, AWAY = Array.from({ length: 2 * FAR + 1 }, (_, i) => i - FAR), STEPS = AWAY.flatMap(r => AWAY.map(c => [c, r])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
function eyesIn(looks, play, own) {
  const { figure, eyes } = own.standing(play.view), out = new Map();
  if (!eyes.length) return null;
  for (const [name, { art, moved: [bc, br] = [0, 0] }] of looks) {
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
  return withLooks(now, play, out, palette);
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
  const { figure, eyes } = standing(view), its = new Set(eyes.map(q => squareOf(q.c, q.r))), painted = new Set(eyes.filter(q => !q.engine).map(q => q.tag)), rest = [...figure.squares.values()].filter(q => !its.has(squareOf(q.c, q.r)));
  const near = around(eyes, eyes), inInk = q => { const ch = inPicture(q); return ch === '.' ? undefined : { ch, color: colorOf(ch) }; };
  // The color most squares around the eyes have at rest, and the letter most have in the picture.
  const face = most(near, q => figure.squares.get(squareOf(q.c, q.r)))?.color, ink = most(near, inInk), changed = !!ink && ink.color !== face;
  const others = new Set(rest.map(q => q.tag)), stays = ({ tag }) => painted.has(tag) || (!changed && !others.has(tag));
  return {
    behind(from, back) {
      if (!back) return '.';
      if (stays(back)) return back;
      const far = q => Math.min(...from.map(eye => Math.hypot(q.c - eye.c, q.r - eye.r))), same = rest.filter(q => q.tag === back.tag && inPicture(q) !== '.');
      const now = same.length ? inInk(same.reduce((best, q) => (far(q) < far(best) ? q : best))) : ink;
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
  const [body, pictures] = takePictures(design.body), c = begin(made), all = begin(true);
  c.colors = new Map([...Object.entries(colors), ...colorsOf(body)]);
  // (One of ours without legs that doesn't float walks: for the check it has legs of no length.)
  const plays = cleanPlays(design.plays, pictures, floats || made ? body : { ...body, legs: { ...body.legs, length: 0 } }, c), arts = plays.flatMap(({ looks }) => Object.values(looks).map(look => look.art));
  if (c.notes.length) return c.notes[0].code === 'limit' ? 'room' : 'empty';
  return fits(() => { for (const art of arts) spend(art.length * art[0].length, all); return true; }) ? null : 'room';
}
// { why } when that play can't be seen in it, in itself or in a skin of its own, or is too much to draw. Else null.
function unseen(design, play, { made }) {
  const [body, pictures] = takePictures(design.body), c = begin(made), side = play.view === 'side', one = { play, looks: Object.fromEntries(play.steps.map(([look]) => [look, pictures[play.view][look]])) };
  c.colors = colorsOf(body);
  c.free = true;                       // (how much there is to read of it all is asked once, at the end)
  const everywhere = squaresIn => [null, ...Object.keys(design.skins || {})].every(key => {
    // (A skin with looks of its own doesn't have the pictures: there it doesn't play.)
    const skin = key ? design.skins[key] : {}, look = key ? lookFor(design, key) : lookFor(design), worn = look.design || design;
    return !!(side ? skin.body?.side : skin.body)?.variants || drawn(squaresIn(worn, skin), staysSeen(worn.body, look), worn.body, c)(one);
  });
  if (!everywhere(() => () => 0)) return { why: 'empty' };
  if (!everywhere(({ body: figure, items }, { extra }) => countSquares(figure, { base: body, shapes: design.shapes, extra, items }, c).picture)) return { why: 'room' };
  return made && !passes(design) ? { why: 'room' } : null;
}
