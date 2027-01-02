// The name of each thing a companion does that a mode can switch by itself, and what goes with it: its size, and the events it is for.
// Names are made here and nowhere else. What a person switched is saved under them (modes.of.<companion> and modes.all in saved-modes.js), so
// a name never comes to mean something else, and what is called something else from now on gets a line in RENAMED.
//
//   does:<id>               whatever has an id in the catalog, whoever does it: does:jetpack, does:think, does:fight.duel
//   idle:<ability>          what a design brings along ("moves" in design.json): an own thing ...
//   travel:<ability>        ... an own way to travel ...
//   snow:<ability>          ... and what only it does where snow lies ("weather" in its moves)
//   attack:<style>.<move>   one of its attacks, where it has several
//   epic:<ability>          a last resort in a duel ("ultra" in its "fight")
//   play:<id>               an animation somebody drew for it, for now and then, a dance, a way to travel or a blow (SWITCHED in play-moments.js)
//
// One thing has one name, also where it serves two occasions: an own thing that is a snow game as well is idle:<ability> both times.
// The two parts of file basketball are one game, does:basketball.
//
// What a companion has exactly one of has no name, because there is a switch already for whether it does it at all: how it sleeps
// (does:nap), how it plays with the pointer (does:pointer), its only attack (does:fight.duel, does:pests). Nor has how it walks and hops, nor
// the dances everybody knows (hasSwitch in catalog.js), nor a row that a host brings along.
//
//   nameOf(design, { kind, id })   the name of a thing as the engine knows it, or null for what has none.
//                                  id: an action of the catalog, an entry of the design's moves or its "ultra", attack.<style>.<move>, or an
//                                  animation somebody drew (<companion>.<its id>, or its id alone). kind: one of KINDS. Without it `id` is taken as
//                                  a companion's settings have it ("does"). It goes by the design and the id alone, so what there is has the same
//                                  name before the abilities are loaded and after. Only an attack that isn't there any more has one until its
//                                  ability is loaded, and none after: whoever saves a name before that asks known() again later. Whether the
//                                  companion can do an action of the catalog it doesn't say
//   namesFor(design)               all that can be switched for it, [{ name, size, events, bySize }], or null until its abilities are loaded
//   aboutName(design, name)        one of those: null while that can't be told yet, undefined for what this companion can't do at all
//   sizeOfName(design, name)       its size alone, one of MODE_SIZES (of what it only does with a friend: that one), or null where it has none: an
//                                  attack, a dance, and the rows that stand for all an event brings (fights, evil, bugs, parties, snow)
//   sizeOfName(design, name, true)   ... and with a friend
//   eventsOf(design, name)         what it can serve at all, out of MODE_EVENTS: [] for what only comes by itself
//   known(name)                    whether this version has such a thing: true, false, or null for an attack whose ability is still to be loaded.
//                                  (One that somebody drew is known by how its name looks)
//   nameNow(name)                  what something saved is called now
//
// bySize: whether the switch of its size stands over it. That is so for what comes by itself and for the last resorts (which need their event,
// too). It isn't for what only comes with an event: an attack, a dance, a snow game, a nap. They are on no size's list, and they don't count
// where nobody has a size. An own thing that is a snow game as well goes by its size when it comes by itself, and by snow when it is that game.
//
// The design is the one that runs (`me.design`): with what its plan adds (plans.js), and with its animations among its moves (plays.js).

import { BUILT_IN, ability, abilityNames, ultrasOf } from './abilities.js';
import { ACTIONS, ALWAYS, EVENTS, attackMoves, attackStyle, hasSwitch, ownIdle, ownTravel, possible, sleepStyle } from './catalog.js';
import { isMadeId } from './made-name.js';
import { SIZES } from './mode-sizes.js';
import { isSwitched } from './play-moments.js';
import { isPlayName, playsFor } from './plays-here.js';

export const KINDS = ['does', 'idle', 'travel', 'snow', 'attack', 'epic', 'play'];
export const MODE_SIZES = ['calm', 'playful', 'big', 'epic'];

// The events that a mode switches, and the actions of the catalog each of them is: those there are for everyone, and snow and naps.
const ACTIONS_OF = { ...EVENTS, naps: ['nap', 'bed'], snow: ['weather'] };
export const MODE_EVENTS = ['parties', 'fights', 'bugs', 'evil', 'naps', 'pointer', 'snow'];

// The name something once had -> the one it has now. An old name is one that nothing else has.
export const RENAMED = new Map();
export const nameNow = name => RENAMED.get(name) ?? name;

// ---------- of the catalog ----------
const GAME = 'basketball', ITS_PARTS = ALWAYS.map(({ id }) => id);
const CATALOG = new Set([...ACTIONS, ...ALWAYS].map(({ id }) => id));
// (A nap has no switch in a companion's settings, and has one in a mode.)
const TICKED = new Set([...ACTIONS.map(({ id }) => id).filter(id => hasSwitch(id) || id === 'nap'), GAME]);
const inCatalog = id => (ITS_PARTS.includes(id) ? GAME : id);
// Whether the companion can do it. null: that isn't known yet, for a bed that only its own way to sleep has.
function isAble(design, id) {
  if (id === GAME) return ITS_PARTS.some(part => possible(design, part));
  const style = sleepStyle(design);
  return possible(design, id) || (id === 'bed' && !BUILT_IN.has(style) && !ability(style) ? null : false);
}

// ---------- brought along by a design ----------
const BROUGHT = { idle: ownIdle, travel: ownTravel, snow: design => design.moves?.weather ?? [], epic: ultrasOf };
const brings = (design, kind, id) => BROUGHT[kind](design).includes(id);
// (A snow game that is somebody's own thing as well has the name of that, whoever has it.)
const broughtName = (kind, id) => `${kind === 'snow' && Object.hasOwn(SIZES.idle, id) ? 'idle' : kind}:${id}`;

// ---------- attacks ----------
// The abilities with several attacks ("moves" in abilities.js), which are switched one by one: what is known of them before they are loaded.
const SEVERAL = new Set(`
  banditfight bytefight caduceus clickaway despoina eggroll enchantress firebird gadgetfight glyphfight goldfight gorgon gumdrop haunt hellhound
  hoplite huntress inkfight lordofthedead mischief mixbeam naughty packetfight pixelfight playerfight protectress qubitfight robinshots sealord
  seedspit slowswipe snowvolley stardust stickyslap strategist sunarrows switches thunderer thunderhooves todofight typefight unicornhorn usbfight
  vampire voxelfight
`.trim().split(/\s+/));
const attackNamed = (design, id) => attackMoves(design).find(one => one.id === `attack.${id}`);

// ---------- drawn by somebody ----------
const drawnId = (design, id) => (id.startsWith(`${design.id}.`) ? id.slice(design.id.length + 1) : id);
const isDrawnId = id => isMadeId(id.replace(/^scene-/, ''));    // (sceneId in play-pictures.js: one with things in it)
const drawn = (design, id) => design.plays?.find(play => play.id === id);

// ---------- the names ----------
const parted = name => { const at = name.indexOf(':'); return [name.slice(0, at), name.slice(at + 1)]; };      // [its kind, the rest of it]

export function nameOf(design, { kind, id }) {
  const wanted = kind ? [kind] : KINDS;
  if (CATALOG.has(id)) return TICKED.has(inCatalog(id)) ? `does:${inCatalog(id)}` : null;
  const play = drawnId(design, id);
  // (One that isn't in the design was deleted, and can be brought back.)
  if (isDrawnId(play)) return isSwitched(drawn(design, play)?.as ?? 'idle') ? `play:${play}` : null;
  const attacks = `attack.${attackStyle(design)}.`, isAttack = id.startsWith('attack.');
  if (id.startsWith(attacks)) { const name = nameNow(id.replace('.', ':')); return known(name) === false ? null : name; }
  const found = wanted.find(one => Object.hasOwn(BROUGHT, one) && brings(design, one, id));
  if (found) return broughtName(found, id);
  // (Nothing it has today is called that: what had the name once.)
  return wanted.map(one => RENAMED.get(isAttack ? id.replace('.', ':') : `${one}:${id}`)).find(Boolean) ?? null;
}

export function known(name) {
  if (typeof name !== 'string') return false;
  const [kind, id] = parted(nameNow(name));
  if (kind === 'does') return TICKED.has(id);
  if (kind === 'play') return isDrawnId(id);
  if (kind !== 'attack') return KINDS.includes(kind) && Object.hasOwn(SIZES[kind], id) && broughtName(kind, id) === `${kind}:${id}`;
  const [style, ...move] = id.split('.');
  if (move.length !== 1 || !move[0] || BUILT_IN.has(style)) return false;
  if (ability(style)) return !!attackNamed({ moves: { attack: style } }, id);
  return SEVERAL.has(style) ? null : false;
}

// ---------- what goes with them ----------
// How often an attack is picked for a bug and in a duel ("moves" in abilities.js): never where it says 0.
const goesForBugs = ({ pest, near = 1, far = 1 }) => (pest ?? Math.max(near, far)) > 0, comesInDuels = ({ duel = 1 }) => duel > 0;

// By kind: what a thing is for this companion, { size, events, bySize }, the size as mode-sizes.js has it. null and undefined: as aboutName.
const ABOUT = {
  does(design, id) {
    const able = TICKED.has(id) && isAble(design, id);
    if (!able) return able === null ? null : undefined;
    const events = MODE_EVENTS.filter(event => ACTIONS_OF[event].includes(id)), own = id === 'pointer' ? SIZES.pointer[design.moves?.pointer] : null;
    return { size: own ?? SIZES.does[id] ?? null, events, bySize: !events.length };
  },
  idle(design, id) {
    const own = brings(design, 'idle', id), snow = brings(design, 'snow', id);
    return own || snow ? { size: SIZES.idle[id], events: snow ? ['snow'] : [], bySize: own } : undefined;
  },
  travel: (design, id) => (brings(design, 'travel', id) ? { size: SIZES.travel[id], events: [], bySize: true } : undefined),
  snow: (design, id) => (brings(design, 'snow', id) ? { size: SIZES.snow[id], events: ['snow'], bySize: false } : undefined),
  epic: (design, id) => (brings(design, 'epic', id) ? { size: SIZES.epic[id], events: ['fights'], bySize: true } : undefined),
  attack(design, id) {
    const style = attackStyle(design);
    if (BUILT_IN.has(style) || !id.startsWith(`${style}.`)) return undefined;
    if (!ability(style)) return null;
    const move = attackNamed(design, id)?.move;
    return move && { size: null, events: [...(comesInDuels(move) ? ['fights'] : []), ...(goesForBugs(move) ? ['bugs'] : [])], bySize: false };
  },
  play(design, id) {
    const play = drawn(design, id);
    if (!play || !isSwitched(play.as)) return undefined;
    const event = { dance: 'parties', fight: 'fights' }[play.as];
    return event ? { size: null, events: [event], bySize: false } : { size: playsFor(design).staysClose(design, play) ? 'calm' : 'playful', events: [], bySize: true };
  },
};
function find(design, name) {
  const [kind, id] = typeof name === 'string' ? parted(nameNow(name)) : [];
  return KINDS.includes(kind) && known(name) !== false ? ABOUT[kind](design, id) : undefined;
}
// (With a friend it's the second of two sizes, alone the first, or the only one there is.)
const sizeFor = (size, withFriend) => (Array.isArray(size) ? (withFriend ? size[1] : size[0] ?? size[1]) : size);

export function aboutName(design, name) {
  const found = find(design, name);
  return found && { name: nameNow(name), ...found, size: sizeFor(found.size) };
}
export const sizeOfName = (design, name, withFriend = false) => { const found = find(design, name); return found && sizeFor(found.size, withFriend); };
export const eventsOf = (design, name) => { const found = find(design, name); return found && found.events; };

export function namesFor(design) {
  if (!abilityNames(design).every(ability)) return null;
  const names = [
    ...[...TICKED].map(id => `does:${id}`),
    ...Object.keys(BROUGHT).flatMap(kind => BROUGHT[kind](design).filter(id => !isPlayName(id)).map(id => broughtName(kind, id))),
    ...attackMoves(design).map(({ id }) => id.replace('.', ':')),
    ...(design.plays ?? []).map(({ id }) => `play:${id}`),
  ];
  return [...new Set(names)].map(name => aboutName(design, name)).filter(Boolean);
}
