// A companion's settings: the person's choices for it, kept apart from its design (what it is and
// what it can do). Plain data, so the preview keeps it in the browser and the desktop app
// with its own settings:
//   { skin: 'gold', paint: { 'head#F0C09A': false, … }, outfit: { head: 'crown', body: 'none' }, size: 1, activity: 'calm',
//     parachute: { color: 'match', pattern: 'stripes' }, block: 'linen',
//     plays: { walk: 'my-…', sleep: 'my-…' },
//     does: { jetpack: false, 'party.host': true, 'attack.hoplite.thrust': false } }       (only what differs from the defaults)
// paint is which of its colors take the skin's and which stay (paint.js), and which single squares do ("squares": paint-squares.js),
// or {}: as its design says. It's always there, also when the choice is empty.
// size is a step bigger or smaller than the others (see SIZES in companion.js). activity is its own
// behavior level (OWN_LEVELS in activity.js: the screen's levels, then Still), or null: like
// everyone (the screen's level). Settings saved before it existed have none, so they stay like
// everyone. block is what it builds with, only for one whose design lists some ("blocks", from its
// plan: plans.js), or null: the first of them.
// applySettings checks everything against what exists, so old or broken settings fall back to
// the defaults instead of breaking the companion.
//
// skin, outfit and parachute are what was chosen (me.chosen), and only that is ever shown as chosen, copied or saved. What it wears
// can be something else, for two reasons:
// - It can be chosen and not be there: a skin somebody made ("my-..."), whose file comes later, is gone for now, or another window has it;
//   a hat, clothes or a pattern of a newer version, or gone from this one. Then the choice is kept and written back, and meanwhile the
//   companion wears "original", no hat, no clothes, and its parachute is plain and has the color of what it wears ("match"). wornOf says
//   what there is of it (runtime/follow-own.js asks it again when such a skin comes or goes).
// - It can have something else on for a while: a nightcap, a dance's top hat, a hat it has stolen. wearForNow puts that on and wearChosen
//   takes it off again, to whatever is chosen by then. Nothing else writes a companion's outfit or its parachute.
//
// activity and does are what was chosen, too: what it goes by is in me.activity and me.does, where a page can have laid
// something of its own over them for a while (goBy; forNow in the runtime). That is never among its settings.
//
// plays is which animation somebody made it has at each picked moment, by its id. A moment that isn't in it:
// what it does by itself. It's always there, {} too, and replaced as a whole.
// Those for now and then are switches in `does`, under the name of the move (playName in play-pictures.js), on at the start.
// Like a skin, an animation can be chosen or switched off and not be there: what it is, is kept and written back, and counts
// once its file is here (runtime/follow-own.js). (Of the switches the newest MOST_OFF: files that are gone for good.)
// A switch there is no longer (hasSwitch in catalog.js: naps, the ready dances, file basketball) is written back as it was
// saved, too, and changes nothing. A single attack (attackMoves there), or a bed that only its own way of sleeping has, is
// known once its abilities are here: until then what was chosen waits where it was saved (newSwitches).
// What can be switched for everyone (EVENTS there) is off for this one alone also where it is anyway: while it's on for
// everyone, that keeps this one out.

import { blockId } from './made-name.js';
import { colorId, lookFor, skinsFor } from './skins.js';
import { hatHere, outfitHere } from './outfits.js';
import { CHUTE_PATTERNS } from './props.js';
import { ability } from './abilities.js';
import { actionsFor, attackMoves, attackStyle, canByDefault, cleanEvents, eventOf, hasSwitch, possible } from './catalog.js';
import { SIZES, scaleOf, spotScale } from './companion.js';
import { OWN_LEVELS } from './activity.js';
import { choice, sizeStep } from './setting-values.js';

const MOMENTS = ['walk', 'fly', 'sleep', 'attack', 'hop', 'pointer', 'win', 'lose'], MOST_OFF = 100;
// A hat, clothes or a pattern, also one there is only elsewhere.
const isName = key => typeof key === 'string' && /^[a-z][a-z0-9-]{0,39}$/i.test(key) && !(key in Object.prototype);
const MOST = 400, NAME = /^(?:(?:head|(?:top|legs)(?:-skin)?)#[0-9A-F]{6}|[^#]{1,6})$/u;   // (more names than any drawing has aren't a choice)

const recordOf = its => (typeof its === 'object' && its !== null && !Array.isArray(its) ? its : {});
// A choice of its colors (paint.js) as it can be kept, from whatever was saved. Names the drawing doesn't have stay in it: the drawing they
// belong to may come after it.
const knownPaint = (name, on) => (name === 'squares' ? gridsIn(on).length > 0 : NAME.test(name) && (on === null || typeof on === 'boolean'));
// Single squares (paint-squares.js): a grid for each of some drawings, by its key, as it's written there. Larger ones, and more of them, than any
// drawing has are no choice. One that can't be read is left out, and the others count.
function isGrid([key, text]) {
  const [, w, h, marks] = (typeof text === 'string' && /^([1-9]\d?)x([1-9]\d?):([#-[\]-t]*)$/.exec(text)) || [];
  return /^[a-z][\w.-]{0,59}$/i.test(key) && w <= 64 && h <= 64 && marks.length <= Math.ceil(w * h / 4);
}
function gridsIn(squares) {
  const all = Object.entries(recordOf(squares)).filter(isGrid);
  return all.length <= 40 ? all : [];
}
export function checkPaint(paint) {
  const its = Object.entries(recordOf(paint)).filter(([name, on]) => knownPaint(name, on));
  return its.length > MOST ? {} : Object.fromEntries(its.map(([name, on]) => [name, name === 'squares' ? Object.fromEntries(gridsIn(on)) : on]));
}

// What it builds with when nobody chose.
const firstBlock = design => Object.keys(design.blocks)[0];
// The key of a skin somebody made, whether it's there or not. (Shaped like the id of a companion or an animation somebody
// made: made-file.js, which the website's script does without.)
export const isOwnSkin = key => typeof key === 'string' && /^my-[a-z0-9]{12}$/.test(key);
const ownSwitch = (design, id) => id.startsWith(design.id + '.') && isOwnSkin(id.slice(design.id.length + 1));

// These switches are ours even when they aren't written back (the default, or past MOST_OFF).
const waiting = (design, id) => id.startsWith('attack.') && !ability(attackStyle(design));
const knownSwitch = (design, id, on) => typeof on === 'boolean' && (!hasSwitch(id) || ownSwitch(design, id) || (!waiting(design, id) && possible(design, id)));
// Of its actions and single attacks: only what differs from the defaults, so a later change of a default still reaches it. (Off is
// kept anyway for what can be switched for everyone, and on for an attack that came later: catalog.js.)
const cameLater = (design, id) => attackMoves(design).some(one => one.id === id && one.move.later);
const keptSwitch = (design, id, on) => knownSwitch(design, id, on) && (on !== canByDefault(design, id) || (on ? cameLater(design, id) : !!eventOf(id)));
const knownPlay = (moment, id) => MOMENTS.includes(moment) && isOwnSkin(id);

// What there is of what was chosen: { skin, chute, outfit, pattern }.
export function wornOf(me) {
  const { design, chosen } = me, skins = skinsFor(design), there = (key, none) => (skins.includes(key) ? key : none);
  return { skin: there(chosen.skin, 'original'), chute: there(chosen.chute, 'match'), outfit: outfitHere(me), pattern: choice(CHUTE_PATTERNS, chosen.pattern, 'plain') };
}

export function settingsOf(me) {
  const { skin, chute: color, outfit, pattern, activity, does } = me.chosen;
  return { skin, paint: { ...me.paint }, outfit: { ...outfit }, size: me.size || 0, activity, parachute: { color, pattern },
    ...(me.design.blocks && { block: me.block === firstBlock(me.design) ? null : me.block ?? null }), plays: { ...me.plays }, does: { ...does } };
}

// Keep unfamiliar choices only on the way back to storage. Outfit and parachute change one
// field at a time. Colors, switches and picks replace all the ones we know, even when taken out.
function beside(chosen, saved, change, known) {
  const keep = ([key, value]) => !Object.hasOwn(change ?? {}, key) && !known?.(key, value);
  return { ...chosen, ...Object.fromEntries(Object.entries(saved).filter(keep)) };
}

export function settingsToSave(design, chosen, saved, change) {
  // An old size in words becomes a number, the first block becomes null.
  const normalized = (key, value) => (key === 'size' && sizeStep(value, SIZES, null) !== null)
    || (key === 'block' && design.blocks && value === firstBlock(design));
  const both = beside(chosen, saved, change, normalized);
  const maps = { outfit: null, parachute: null, paint: knownPaint, plays: knownPlay, does: (id, on) => knownSwitch(design, id, on) };
  // (Recoloring one part names every other color, too: with null where nobody chose anything we know of. That is no new choice.)
  const colors = Object.fromEntries(Object.entries(change?.paint ?? {}).filter(([, on]) => on !== null));
  for (const [key, known] of Object.entries(maps)) {
    const was = saved[key];
    if (was && typeof was === 'object' && !Array.isArray(was)) both[key] = beside(chosen[key], was, key === 'paint' ? colors : change?.[key], known);
  }
  // (A grid of single squares that can't be read here stays beside the others.)
  const unread = Object.entries(recordOf(recordOf(saved.paint).squares)).filter(one => !isGrid(one));
  if (unread.length) both.paint = { ...both.paint, squares: { ...Object.fromEntries(unread), ...both.paint.squares } };
  // A switch set before its moves arrive waits in storage too.
  for (const [id, on] of Object.entries(change?.does ?? {})) {
    if (typeof on !== 'boolean' || !waiting(design, id) || !possible(design, id)) continue;
    if (both.does === chosen.does) both.does = { ...chosen.does };
    both.does[id] = on;
  }
  return both;
}

export function eventsToSave(chosen, saved, change) {
  const known = cleanEvents(saved);
  return beside(chosen, saved, change, key => Object.hasOwn(known, key));
}

// What counts of the switches that were chosen: not those of what has none any more.
const counting = does => Object.fromEntries(Object.entries(does ?? {}).filter(([id]) => hasSwitch(id)));

// The same companion as the person set it up, for can() and keepsStill(): what a menu shows and changes, whatever a page wants
// of it for now (goBy).
export const asChosen = ({ design, chosen }) => ({ design, activity: chosen?.activity ?? null, does: counting(chosen?.does) });

// What it goes by from now on: what was chosen, and over it what a page wants of it for now, { activity, does }, either or both.
export function goBy(me, now = {}) {
  me.activity = now.activity === undefined ? me.chosen.activity : now.activity;
  me.does = { ...counting(me.chosen.does), ...now.does };
}

// Switches we couldn't check the last time the settings were read: the single attacks, and an action that takes one of its
// abilities (a bed for its own way of sleeping).
export function newSwitches(me, saved) {
  const found = {};
  for (const { id } of [...actionsFor(me.design), ...attackMoves(me.design)]) {
    if (hasSwitch(id) && !Object.hasOwn(me.chosen.does, id) && keptSwitch(me.design, id, saved?.[id])) found[id] = saved[id];
  }
  return found;
}

// It and its little ones in this look from now on.
export function wear(me, look) {
  me.look = look;
  for (const b of me.babies) b.c.look = look;
}

// Its hat, its clothes and its parachute from now on: what was chosen, and over it what it has on for a while.
export function dress(me) {
  const { chute: color, pattern, outfit } = wornOf(me), { body, head } = { ...outfit, ...me.wornForNow, ...(me.wornForNow?.head && { head: hatHere(me.design, me.wornForNow.head) }) };   // (one that somebody made can have changed, or be gone)
  // (Other clothes: what it had put on itself comes off, and they are new, also if it has had the same before: dressed counts that.)
  if (body !== me.outfit.body) Object.assign(me, { over: null, dressed: (me.dressed ?? 0) + 1 });
  if (body !== me.outfit.body || head !== me.outfit.head) me.outfit = { body, head };
  me.parachute = { color, pattern };
}
// Something on for a while, { head } or { body }, in the place of what it had on for a while before.
export function wearForNow(me, outfit) { me.wornForNow = outfit; dress(me); }
export function wearChosen(me) {
  if (!me.wornForNow) return;
  me.wornForNow = null;
  dress(me);
}

export function applySettings(me, s = {}) {
  const design = me.design, skins = skinsFor(design), known = key => skins.includes(key) || isOwnSkin(key) || (!import.meta.companionsEmbed && colorId(key));
  const color = s.parachute?.color, pattern = s.parachute?.pattern, inSlot = slot => (design.outfits?.includes(slot) && isName(s.outfit?.[slot]) ? s.outfit[slot] : 'none');
  me.chosen = { skin: known(s.skin) ? s.skin : 'original', chute: known(color) ? color : 'match', outfit: { body: inSlot('body'), head: inSlot('head') }, pattern: isName(pattern) ? pattern : 'plain' };
  me.paint = checkPaint(s.paint);
  wear(me, lookFor(design, wornOf(me).skin, me.paint));
  dress(me);
  me.size = sizeStep(s.size, SIZES);
  me.s = me.anchor ? spotScale(me, me.anchor) : scaleOf(me);
  me.chosen.activity = choice(OWN_LEVELS, s.activity, null);
  if (design.blocks) me.block = typeof s.block === 'string' && (Object.hasOwn(design.blocks, s.block) || (!import.meta.companionsEmbed && blockId(s.block))) ? s.block : firstBlock(design);
  me.plays = Object.fromEntries(MOMENTS.map(as => [as, s.plays?.[as]]).filter(([, id]) => isOwnSkin(id)));
  // (What is off of the animations that aren't here, the last ones first: a choice goes to the end.)
  const actions = new Set(actionsFor(design).map(a => a.id));
  let room = MOST_OFF;
  const isKept = ([id, on]) => {
    if (typeof on !== 'boolean') return false;
    if (!hasSwitch(id)) return true;
    if (actions.has(id) || id.startsWith('attack.')) return keptSwitch(design, id, on);
    return !on && ownSwitch(design, id) && room-- > 0;
  };
  me.chosen.does = Object.fromEntries(Object.entries(s.does || {}).reverse().filter(isKept).reverse());
  goBy(me);
}
