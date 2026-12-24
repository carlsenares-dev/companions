// A companion's settings: the person's choices for it, kept apart from its design (what it is and
// what it can do). Plain data, so the preview keeps it in the browser and the desktop app
// with its own settings:
//   { skin: 'gold', paint: { 'head#F0C09A': false, … }, outfit: { head: 'crown', body: 'none' }, size: 1, activity: 'calm',
//     parachute: { color: 'match', pattern: 'stripes' }, block: 'linen',
//     does: { jetpack: false, 'party.host': true } }       (only what differs from the defaults)
// paint is which of its colors take the skin's and which stay (paint.js), or {}: as its design says. It's always
// there, so that going back to that reaches the other pages a host tells.
// size is a step bigger or smaller than the others (see SIZES in companion.js). activity is its own
// behavior level (OWN_LEVELS in activity.js: the screen's levels, then Still), or null: like
// everyone (the screen's level). Settings saved before it existed have none, so they stay like
// everyone. block is what it builds with, only for one whose design lists some ("blocks", from its
// plan: plans.js), or null: the first of them. (Null rather than left out, so that going back to it
// reaches the other pages a host tells: setCompanion there merges.)
// applySettings checks everything against what exists, so old or broken settings fall back to
// the defaults instead of breaking the companion.
//
// skin and parachute.color are what was chosen. A skin somebody made ("my-...") can be chosen and not be there: its file
// comes later, is gone for now, or another window has it. Then the choice is kept (me.chosen) and written back, and
// meanwhile the companion wears "original", its parachute the color of what it wears ("match"). wornOf says what it wears
// (runtime/own-skins.js asks it again when such a skin comes or goes).

import { lookFor, skinsFor } from './skins.js';
import { wardrobe } from './outfits.js';
import { CHUTE_PATTERNS } from './props.js';
import { actionsFor, canByDefault } from './catalog.js';
import { SIZES, scaleOf, spotScale } from './companion.js';
import { OWN_LEVELS } from './activity.js';

const MOST = 400, NAME = /^(?:(?:head|(?:top|legs)(?:-skin)?)#[0-9A-F]{6}|[^#]{1,6})$/u;   // (more names than any drawing has aren't a choice)

// A choice of its colors (paint.js) as it can be kept, from whatever was saved. Names the drawing doesn't have stay in it: the drawing they
// belong to may come after it.
export function checkPaint(paint) {
  if (typeof paint !== 'object' || paint === null || Array.isArray(paint) || Object.keys(paint).length > MOST) return {};
  return Object.fromEntries(Object.entries(paint).filter(([name, on]) => NAME.test(name) && (on === null || typeof on === 'boolean')));
}

// What it builds with when nobody chose.
const firstBlock = design => Object.keys(design.blocks)[0];
// The key of a skin somebody made, whether it's there or not. (Shaped like the id of a companion somebody made:
// made-file.js, which the website's script does without.)
export const isOwnSkin = key => typeof key === 'string' && /^my-[a-z0-9]{12}$/.test(key);

// What it wears of what was chosen: { skin, chute }.
export function wornOf({ design, chosen }) {
  const skins = skinsFor(design), there = (key, none) => (skins.includes(key) ? key : none);
  return { skin: there(chosen.skin, 'original'), chute: there(chosen.chute, 'match') };
}

export function settingsOf(me) {
  const head = 'restoreHead' in me ? me.restoreHead : me.outfit.head;     // not the nightcap it sleeps in
  return { skin: me.chosen.skin, paint: { ...me.paint }, outfit: { ...me.outfit, head }, size: me.size || 0, activity: me.activity ?? null, parachute: { ...me.parachute, color: me.chosen.chute },
    ...(me.design.blocks && { block: me.block === firstBlock(me.design) ? null : me.block ?? null }), does: { ...me.does } };
}

// It and its little ones in this look from now on.
export function wear(me, look) {
  me.look = look;
  for (const b of me.babies) b.c.look = look;
}

export function applySettings(me, s = {}) {
  const design = me.design, skins = skinsFor(design), known = key => skins.includes(key) || isOwnSkin(key);
  const color = s.parachute?.color, pattern = s.parachute?.pattern;
  me.chosen = { skin: known(s.skin) ? s.skin : 'original', chute: known(color) ? color : 'match' };
  me.paint = checkPaint(s.paint);
  const worn = wornOf(me);
  wear(me, lookFor(design, worn.skin, me.paint));
  const outfit = { body: 'none', head: 'none' };
  for (const slot of design.outfits || []) if (typeof s.outfit?.[slot] === 'string' && Object.hasOwn(wardrobe(design, slot), s.outfit[slot])) outfit[slot] = s.outfit[slot];
  if ('restoreHead' in me) { me.restoreHead = outfit.head; outfit.head = me.outfit.head; }   // asleep: the nightcap stays on
  if (outfit.body !== me.outfit.body) me.over = null;                // other clothes chosen: what it had put on itself comes off
  me.outfit = outfit;
  me.size = String(s.size) in SIZES ? Number(s.size) : 0;
  me.s = me.anchor ? spotScale(me, me.anchor) : scaleOf(me);
  me.activity = Object.hasOwn(OWN_LEVELS, s.activity) ? s.activity : null;
  me.parachute = { color: worn.chute, pattern: CHUTE_PATTERNS[pattern] ? pattern : 'plain' };
  if (design.blocks) me.block = typeof s.block === 'string' && Object.hasOwn(design.blocks, s.block) ? s.block : firstBlock(design);
  // Only choices that differ from the defaults are kept, so a later change of a default still reaches it.
  const actions = new Set(actionsFor(design).map(a => a.id));
  me.does = Object.fromEntries(Object.entries(s.does || {})
    .filter(([id, on]) => actions.has(id) && typeof on === 'boolean' && on !== canByDefault(design, id)));
}
