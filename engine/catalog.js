// Everything companions do on their own, in one list. The decisions (what to do next, how to
// get somewhere, who plays together, which dance move) ask can(me, id) before picking anything,
// and the settings menu shows this list, so a new action needs an entry here and nothing else
// to be switchable.
//
// Whether a companion does something: the person's setting if there is one (me.does), else the
// design's default ("does" in design.json), else the action's own default. An action the design
// can't do (no bed, nothing to open up) or never does ("no" in its "moves") is never on and
// doesn't show in the menu.
//
// Parties, fights, bugs and turning evil can also be switched for everyone at once (EVENTS below, forAll in activity.js). Off for
// everyone wins over all there is for one companion; on for everyone counts for each one whose own switch nobody has touched.
//
// Walking, hopping and choosing spots always work: without them a companion couldn't move. File basketball has no switch
// either (ALWAYS below): who throws and who catches goes by the body alone. Nor have naps and the ready dances (hasSwitch).
//
// Each attack of one that has several is a switch, too (attackMoves below), beside the actions and not among them.
//
// A dance somebody made for a companion is a switch of its own beside the ready ones. (No design.json has any: withPlays in
// plays.js puts their names among its moves.)
//
// A design's traits say how it does the basic things ("moves" in design.json):
//   "walk":   "walk" (shuffles sideways, facing you), "profile" (turns and walks side-on, its legs
//             swinging), "hop", "fly", "roll" or "none" (can't walk: it uses its own travel instead), or
//             an ability with a walk of its own ("waddle": a penguin rocking from side to side)
//   "travel": its own ways to get somewhere far (abilities: "foxfirewarp", "burrow", ...). They
//             replace the general ways. One that somebody made keeps those as switches, which then start off.
//   "no":     things it never does at all, never offered: ways it can't travel (a ghost has no
//             jetpack), things that don't suit it (animals don't lean on walls)
//   "attack": how it fights a pest (a bug or a glitch): "sword" or an ability
//   "sleep":  "bed", "sit" (nightcap), or an ability ("tailfan", "hoard")
//   "idle":   its own things to do now and then while it rests (abilities: "graze", ...)
//   "hop":    its own way of doing every small jump, an ability ("bounce": Bit's squishy hop)
//   "pace":   how fast it walks next to the others (0.6: slow, heavy steps)
//   "pointer": its own way to play with the pointer, an ability (pointer.js; Neko chasing it)

import { ability, BUILT_IN } from './abilities.js';
import { forAll } from './activity.js';
import { modesAvailable, screenMode } from './modes.js';
import { armsSeen } from './arms.js';
import { isMadeId } from './made-name.js';
import { isPlayName } from './plays-here.js';

export const walkStyle = design => design.moves?.walk || 'walk';
export const ownTravel = design => design.moves?.travel || [];
export const readyTravel = design => (design.plays?.length ? ownTravel(design).filter(name => !isPlayName(name)) : ownTravel(design));
export const ownIdle = design => design.moves?.idle || [];
export const ownDance = design => design.moves?.dance || [];
export const ownFight = design => design.moves?.fight || [];                 // (attacks somebody drew for it, for a duel alone: plays.js)
export const attackStyle = design => design.moves?.attack || 'sword';
export const sleepStyle = design => design.moves?.sleep || (design.bed ? 'bed' : 'sit');
// One that ever walks. (Not one that floats, nor Corner, which stands on the ground and has only its own way to get about.)
export const walks = design => walkStyle(design) !== 'none';
// One that floats: it hovers above the ground (legs "none" with a length) and can't walk, so it
// gets around through the air (Moby Dock). It flies around in open air now and
// then (wander.js) and rests hovering, never lounging.
export const airborne = design => walkStyle(design) === 'none' && design.body.legs?.style === 'none' && (design.body.legs.length || 0) > 0;

const canOpen = design => !!design.body.variants?.open;
// A general way to travel: for a companion without a way of its own, and for one that somebody made, whatever it has.
const general = (id, label) => ({ id, group: 'travel', label, general: true, needs: design => isMadeId(design.id) || !readyTravel(design).length });

export const ACTIONS = [
  general('jetpack', 'Jetpack'),
  general('hook', 'Grappling hook'),
  general('wormhole', 'Wormhole'),
  general('skywindows', 'Sky windows'),
  general('parachute', 'Parachute'),

  { id: 'wander', group: 'idle', label: 'Flies around', needs: airborne },   // slowly, through open air (wander.js)
  { id: 'lounge', group: 'idle', label: 'Relaxes', needs: design => !airborne(design) },   // (eyes shut, an arm behind its head: not up in the air)
  { id: 'lean', group: 'idle', label: 'Leans on walls' },
  { id: 'text', group: 'idle', label: 'Sits on text' },
  { id: 'sunglasses', group: 'idle', label: 'Sunglasses' },
  { id: 'chair', group: 'idle', label: 'Deck chair' },
  { id: 'think', group: 'idle', label: 'Thinks' },
  { id: 'pests', group: 'idle', label: 'Bugs' },   // they turn up for it
  { id: 'babies', group: 'idle', label: 'Has babies', needs: design => !!design.babies },
  // Pointer play (pointer.js): when the pointer idles near it, it plays with it its own way ("pointer"
  // in its "moves") or the shared one. On only where it fits ("does" in the design: Neko, Cursor, ...).
  { id: 'pointer', group: 'idle', label: 'Pointer play', on: false },
  // Everything it does because of snow, where the host has weather (engine/weather/moves.js): catching a flake, snowballs.
  { id: 'weather', group: 'idle', label: 'Plays in snow' },

  { id: 'nap', group: 'sleep', label: 'Naps while away' },
  { id: 'bed', group: 'sleep', label: 'Sleeps in bed', needs: design => sleepStyle(design) === 'bed' || !!ability(sleepStyle(design))?.bed },   // or its own way of sleeping uses one (a cat curls up on it)

  // Games have a part each companion can play; the menu shows a game's parts on one row ("part").
  { id: 'party.host', group: 'together', label: 'Starts parties', part: 'Throws them', on: false },
  { id: 'party.join', group: 'together', label: 'Dances at parties', part: 'Joins in' },
  // Fights (fights.js): a duel with another, now and then, and rarely turning evil.
  { id: 'fight.duel', group: 'together', label: 'Fights others', part: 'Fights' },
  { id: 'fight.evil', group: 'together', label: 'Turns evil', part: 'Can turn evil', on: false },

  { id: 'dance.bounce', group: 'dance', label: 'Bounce' },
  { id: 'dance.wave', group: 'dance', label: 'Wave' },
  { id: 'dance.sway', group: 'dance', label: 'Side to side' },
  { id: 'dance.step', group: 'dance', label: 'Steps' },
  { id: 'dance.turn', group: 'dance', label: 'Turn' },
  { id: 'dance.jumpy', group: 'dance', label: 'Big jump' },
  { id: 'dance.spin', group: 'dance', label: 'Spin', needs: design => design.moves?.walk === 'roll' },
  { id: 'dance.chomp', group: 'dance', label: 'Open and shut', needs: canOpen },
  { id: 'dance.pulse', group: 'dance', label: 'Pulse', needs: design => !!design.body.variants?.pulse },
];

// What they do without a switch, so it's on no list of those: file basketball, now and then, while somebody who can catch is on
// screen. Whoever has an arm to throw with throws, whoever opens up catches. Both had a switch once: what somebody chose there
// counts for nothing and stays where it was saved (settings.js), and a design's "does" may still name them (design-check.js).
// (What is longer than its whole body is no arm to throw with: the Yo-yo's is its string.)
export const ALWAYS = [
  { id: 'basketball.throw', needs: ({ body }) => armsSeen(body).length > 0 && !(body.arms?.length > body.art?.length) },
  { id: 'basketball.catch', needs: canOpen },
];
const IS_ALWAYS = new Set(ALWAYS.map(a => a.id));
// Naps and the ready dances have no switch any more either, so what was saved for them counts for nothing. A design's "does" can
// still leave one out, and so can a page for a while (forNow in the runtime): a nap would spoil a scene.
const NO_SWITCH = new Set([...IS_ALWAYS, 'nap', ...ACTIONS.filter(a => a.group === 'dance').map(a => a.id)]);
export const hasSwitch = id => !NO_SWITCH.has(id);

// What can be switched for everyone at once, and which actions each of them is.
export const EVENTS = { parties: ['party.host', 'party.join'], fights: ['fight.duel'], bugs: ['pests'], evil: ['fight.evil'], pointer: ['pointer'] };
const EVENT_OF = new Map(Object.entries(EVENTS).flatMap(([event, ids]) => ids.map(id => [id, event])));
export const eventOf = id => EVENT_OF.get(id) ?? null;
// Of what was saved or a host gave: the events there are, each true or false.
export const cleanEvents = given => Object.fromEntries(Object.keys(EVENTS).filter(event => typeof given?.[event] === 'boolean').map(event => [event, given[event]]));
// true or false when somebody switched it for everyone, else undefined.
export const forEveryone = id => forAll.events[EVENT_OF.get(id)];

// The attacks of one that has several ("moves" in its ability): [{ id, label, move }], the id "attack.<style>.<move>" and `move` as the
// ability has it. Each is a switch, on at the start, and a Show me. None for one with a single attack, and none before its
// abilities are loaded.
export function attackMoves(design) {
  const style = attackStyle(design), moves = ability(style)?.moves ?? [];
  return moves.length > 1 ? moves.map(move => ({ id: `attack.${style}.${move.id}`, label: move.label ?? move.move.label, move })) : [];
}
// Whether a Show me of it is an attack on another companion: one of those that take one, or that somebody drew for its duels.
export const strikesFoe = (design, id) => ownFight(design).includes(id) || attackMoves(design).some(one => one.id === id && one.move.partner);
// One of them by its id. Before its abilities are loaded anything that is called like one: what somebody chose isn't to be
// lost because it's asked about too early (settings.js).
function attackBy(design, id) {
  const style = attackStyle(design);
  if (BUILT_IN.has(style) || !id.startsWith(`attack.${style}.`)) return null;
  const label = ability(style) ? attackMoves(design).find(one => one.id === id)?.label : id;
  return label === undefined ? null : { id, group: 'attack', label };
}

const BY_ID = new Map([...ACTIONS, ...ALWAYS].map(a => [a.id, a]));

// An action by id: one from the list, one of the design's own ways to travel, things to do or dances, or one of its attacks.
function actionOf(design, id) {
  if (BY_ID.has(id)) return BY_ID.get(id);
  if (id.startsWith('attack.')) return attackBy(design, id);
  if (ownTravel(design).includes(id)) return { id, group: 'travel', label: ability(id)?.label || id, own: true };
  if (ownIdle(design).includes(id)) return { id, group: 'idle', label: ability(id)?.label || id, own: true };
  if (ownDance(design).includes(id)) return { id, group: 'dance', label: ability(id)?.label || id, own: true };
  if (ownFight(design).includes(id)) return { id, group: 'attack', label: ability(id)?.label || id, own: true };
  return null;
}

// Whether a design could do it at all (has a bed, can open up, doesn't say it never does it),
// whatever the settings say.
export function possible(design, id) {
  const action = actionOf(design, id);
  return !!action && !design.moves?.no?.includes(id) && (!action.needs || action.needs(design));
}

// The actions a design can do at all, in the list's order, its own ways to travel first and its
// own things to do, dances and drawn attacks last. (Not its single attacks: attackMoves.)
export const actionsFor = design => [...ownTravel(design).map(id => actionOf(design, id)), ...ACTIONS.filter(a => possible(design, a.id)),
  ...[...ownIdle(design), ...ownDance(design), ...ownFight(design)].map(id => actionOf(design, id))];

// On unless set otherwise: a general way to travel starts off for one with ways of its own.
const onByDefault = (design, action) => (action.general && readyTravel(design).length ? false : action.on ?? true);

// A mode opens pointer play, hosting and evil by default. Keep the
// defaults used to read and save a person's switches independent of it.
function switchedOn(me, id) {
  return me.does?.[id] ?? (forEveryone(id) === true ||
    (modesAvailable && !!screenMode.mode && BY_ID.get(id)?.on === false && me.design.does?.[id] == null) ||
    (canByDefault(me.design, id) && !staysOff(me, id)));
}

// Does this companion do it (by default, or as the person set it, for it or for everyone)? No for what it can't do at
// all, also another companion's own way: a move several share asks about each one's (tools/catalog.test.mjs
// checks that every action the code asks about is there).
// asked: a person wants it, or it has to get somewhere safe (only what its mode says asks for that: mode-verdict.js).
export function can(me, id, asked) {
  if (!possible(me.design, id)) return false;
  // (What a menu asks about is no companion on a screen: asChosen in settings.js.)
  if (!import.meta.companionsEmbed && screenMode.verdict && me.chosen) return screenMode.verdict.may(me, id, asked);
  if (forEveryone(id) === false) return false;
  return IS_ALWAYS.has(id) || switchedOn(me, id);
}

// Separate an individual choice from a screen-wide veto. A borrowed
// script may have no switch on this design at all.
export function offFor(me, id) {
  if (!me?.design || IS_ALWAYS.has(id)) return false;
  if (me.does?.[id] === false || me.design.moves?.no?.includes(id)) return true;
  if (!BY_ID.has(id) && !ownIdle(me.design).includes(id)) return false;
  return !possible(me.design, id) || !switchedOn(me, id);
}
// An attack that came to be when many had already chosen among the others ("later" in the ability's moves): for whoever has a choice of its own
// among those it stays off until it is switched on.
const staysOff = ({ design, does = {} }, id) => attackMoves(design).some(one => one.id === id && one.move.later) && attackMoves(design).some(one => !one.move.later && one.id in does);

// What it would do without the person's settings.
export function canByDefault(design, id) {
  if (!possible(design, id)) return false;
  return IS_ALWAYS.has(id) || (design.does?.[id] ?? onByDefault(design, actionOf(design, id)));
}

// The attacks that are on, of one that has several. All of them if none is. event: for 'bugs' or for 'fights' (where its mode says that for each).
export function attacksOn(me, event) {
  if (!import.meta.companionsEmbed && screenMode.verdict && me.chosen) return screenMode.verdict.attacks(me, event) ?? attackMoves(me.design);
  const all = attackMoves(me.design), on = all.filter(({ id }) => can(me, id));
  return on.length ? on : all;
}
