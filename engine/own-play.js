// Fits an animation somebody made to our companion as it is drawn today. The file holds what the person saw: the pictures, and
// the main drawing they were made on. Since then we may have drawn the companion anew.
//
//   layOwn(design, files)  → { design, left }
//
//   design   one of ours as it is loaded, without any animation
//   files    each { colors, follows, on, play } as cleanAnimation (own-file.js) gives it: only those that are to play, those
//            that matter most first
//   → design with them laid in (layPlays in lay-plays.js), each in the letters of its own file, also into the looks of our
//            skins. The one given when none can play
//   → left   [{ id, why }], those that can't play now, in the order of `files`: "redrawn", or what layPlays says ("kind", "size",
//            "empty", "room"). There is no other list of reasons
//
//   fitPlay(file, design)  → { play, colors, follows, notIn, why }, what that says of one alone
//
//   why      "redrawn": less than 0.8 of the main drawing it was made on is in today's (likeness in carry.js). Its pictures
//            would show another companion than the one that stands there, so it rests, whatever is worn, and never plays in
//            part. Else null. (Without a drawing for that view there is nothing to compare: layPlays says "size".)
//   notIn    the keys of our skins it rests in, in the order the design has them: restsIn(design, view)
//   the rest is the file's. What a letter follows is asked when it's laid in: one we don't have any more counts for nothing,
//   and its squares have their color in `colors`.
//
//   onToday(file, design)  → the file with today's main drawing in `on`, so it plays again after we have drawn the companion anew. It
//            follows only what is still there. The same file when that is what it says already, or when its pictures don't go with
//            today's drawing. (For when somebody has looked at it and uses it: maker/own-animations.js.)
//
// An animation has the companion's own figure in its pictures. Many of our skins have another one: a hat, a cape, a crown in
// the place of a wreath. So for each skin with drawings of its own, or little ones it adds ("body", "items", "extra"), the whole
// figure as it stands in that skin is laid over the companion's own, square by square, with its limbs and what hangs behind
// it. What counts is what a square is (a letter, a limb, an eye), not its color. Where the squares that aren't the same in both
// are more than a tenth of the companion's own, it rests while that skin is worn, and in every skin a person made from that one.
// It rests, too, where a thing of a few squares would be gone while it plays (a fruit on its head), or be back.
//
// Known limits:
//   - A skin that draws the same figure in other letters (Bit's subpixels) counts as another figure.
//   - What a skin only adds ("extra") would go along in the pictures. It counts all the same: a duck with a pirate's hat is
//     another figure.
//
// Pure: nothing from the browser, and nothing given to it is changed. What was found is kept with the design: the skins of a
// view are looked at once, however many animations there are.

import { limbColors } from './arms.js';
import { laidFlat, mainOf, standsAtRest } from './at-rest.js';
import { likeness } from './carry.js';
import { layPlays } from './lay-plays.js';
import { same } from './made-source.js';
import { cleanAnimation } from './own-file.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';

const SAME = 0.8, ANOTHER = 0.1, THING = 6;                    // (THING: squares)

export function layOwn(design, files) {
  const fits = files.map(file => fitPlay(file, design)), good = fits.filter(({ why }) => !why);
  const { design: laid, left } = layPlays(design, good.map(({ play }) => play), { each: Object.fromEntries(good.map(fit => [fit.play.id, fit])) });
  const whys = new Map(left.map(({ id, why }) => [id, why]));
  return { design: laid, left: fits.flatMap(({ play: { id }, why }) => { const its = why ?? whys.get(id); return its ? [{ id, why: its }] : []; }) };
}

export function fitPlay({ play, colors, follows, on }, design) {
  return { play, colors, follows, notIn: restsIn(design, play.view), why: isRedrawn(on, design) ? 'redrawn' : null };
}

// (An empty square can be a space in our drawings, and never is in a file.)
const dotted = art => art.map(row => row.replaceAll(' ', '.'));

export function onToday(file, design) {
  const { play, colors, follows, on } = file, main = mainOf(design, play.view), only = (of, keeps) => Object.fromEntries(Object.entries(of).filter(keeps));
  if (!main) return file;
  const { palette } = design.body, limbs = limbColors(design.body), there = { ...palette, ...limbs }, kept = only(follows, ([, to]) => Object.hasOwn(there, to));
  const art = dotted(main), used = new Set([...art.join(''), ...Object.values(kept)]);
  const now = { play, colors, follows: kept, on: { view: play.view, palette: { ...only(palette, ([ch]) => used.has(ch)), ...limbs }, art } };
  if (same(on, now.on) && same(follows, kept)) return file;
  const read = cleanAnimation({ for: design.id, ...now });
  return read && !read.left ? now : file;
}

// What is known of a design: { front, side: the skins it rests in there, redrawn: a drawing it was made on, as text -> whether
// today's is another one }.
const known = new WeakMap();
function knownOf(design) {
  if (!known.has(design)) known.set(design, { redrawn: new Map() });
  return known.get(design);
}

function isRedrawn({ view, art }, design) {
  const main = mainOf(design, view), { redrawn } = knownOf(design), text = [view, ...art].join('\n');
  if (!main) return false;
  if (!redrawn.has(text)) redrawn.set(text, likeness(art, dotted(main)) < SAME);
  return redrawn.get(text);
}

export function restsIn(design, view) {
  const its = knownOf(design);
  return its[view] ??= anotherIn(design, view);
}
function anotherIn(design, view) {
  const other = Object.keys(design.skins ?? {}).filter(key => { const { body, items, extra } = design.skins[key]; return body || items || extra; }), own = other.length ? standingIn(design, lookFor(design), view) : null;
  return own ? other.filter(key => {
    const look = lookFor(design, key), its = standingIn(design, look, view), bare = look.extra ? standingIn(design, { ...look, extra: undefined }, view) : its;
    const all = [...new Set([...own.keys(), ...its.keys()])], isGone = at => (own.has(at) ? !its.has(at) : bare.has(at));   // (what it only adds goes along)
    return all.filter(at => own.get(at) !== its.get(at)).length > ANOTHER * own.size || all.filter(isGone).length >= THING;
  }) : [];
}

// The companion as it stands in a look: square (squareOf) -> what it is there: "@" and a letter or the name of a limb, EYE
// for an eye the engine draws, or the color of a thing the engine has itself. null without a drawing for that view.
const EYE = 'eye';
function standingIn(design, look, view) {
  const rest = standsAtRest(look.design || design, view);
  if (!rest) return null;
  const { design: still, pose } = rest, { eyes, side } = still.body, glow = (view === 'side' && side.eye?.glow) || eyes?.glow;
  const rig = buildCompanion(still, { ...pose, extra: look.extra, eyeColors: { white: EYE, iris: EYE, ...(glow && { glow: EYE }) } }, 0);
  // (A sign before the letter only asks for a lighter or darker side of its color: skins.js.)
  return new Map([...laidFlat(rig, look)].map(([at, { tag }]) => [at, tag.replace(/^@[\^_~+](?=.)/u, '@')]));
}
