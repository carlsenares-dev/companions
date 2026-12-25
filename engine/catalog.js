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
// Walking, hopping and choosing spots always work: without them a companion couldn't move. File basketball has no switch
// either (ALWAYS below): who throws and who catches goes by the body alone.
//
// A dance somebody made for a companion is a switch of its own beside the ready ones. (No design.json has any: withPlays in
// plays.js puts their names among its moves.)
//
// A design's traits say how it does the basic things ("moves" in design.json):
//   "walk":   "walk" (shuffles sideways, facing you), "profile" (turns and walks side-on, its legs
//             swinging), "hop", "fly", "roll" or "none" (can't walk: it uses its own travel instead), or
//             an ability with a walk of its own ("waddle": a penguin rocking from side to side)
//   "travel": its own ways to get somewhere far (abilities: "foxfirewarp", "burrow", ...). They
//             replace the general ways, which then start switched off.
//   "no":     things it never does at all, never offered: ways it can't travel (a ghost has no
//             jetpack), things that don't suit it (animals don't lean on walls)
//   "attack": how it fights a pest (a bug or a glitch): "sword" or an ability
//   "sleep":  "bed", "sit" (nightcap), or an ability ("curlup", "hoard")
//   "idle":   its own things to do now and then while it rests (abilities: "graze", ...)
//   "hop":    its own way of doing every small jump, an ability ("bounce": Bit's squishy hop)
//   "pace":   how fast it walks next to the others (0.6: slow, heavy steps)
//   "pointer": its own way to play with the pointer, an ability (pointer.js; Neko chasing it)

import { ability } from './abilities.js';
import { armsSeen } from './arms.js';

export const walkStyle = design => design.moves?.walk || 'walk';
export const ownTravel = design => design.moves?.travel || [];
export const ownIdle = design => design.moves?.idle || [];
export const ownDance = design => design.moves?.dance || [];
export const attackStyle = design => design.moves?.attack || 'sword';
export const sleepStyle = design => design.moves?.sleep || (design.bed ? 'bed' : 'sit');
// One that ever walks. (Not one that floats, nor Corner, which stands on the ground and has only its own way to get about.)
export const walks = design => walkStyle(design) !== 'none';
// One that floats: it hovers above the ground (legs "none" with a length) and can't walk, so it
// gets around through the air (Moby Dock). It flies around in open air now and
// then (wander.js) and rests hovering, never lounging.
export const airborne = design => walkStyle(design) === 'none' && design.body.legs?.style === 'none' && (design.body.legs.length || 0) > 0;

export const GROUPS = {
  travel: 'Getting around',
  idle: 'On its own',
  sleep: 'Sleeping',
  together: 'Together',
  dance: 'Dance moves',
};

const canOpen = design => !!design.body.variants?.open;
// A general way to travel, for everyone: what a companion's own ways replace.
const general = (id, label) => ({ id, group: 'travel', label, general: true });

export const ACTIONS = [
  general('jetpack', 'Jetpack'),
  general('hook', 'Grappling hook'),
  general('wormhole', 'Wormhole'),
  general('skywindows', 'Sky windows'),
  general('parachute', 'Parachute'),

  { id: 'wander', group: 'idle', label: 'Flies around', needs: airborne },   // slowly, through open air (wander.js)
  { id: 'lounge', group: 'idle', label: 'Lounges', needs: design => !airborne(design) },   // (eyes shut, an arm behind its head: not up in the air)
  { id: 'lean', group: 'idle', label: 'Leans on walls' },
  { id: 'text', group: 'idle', label: 'Sits on text' },
  { id: 'sunglasses', group: 'idle', label: 'Sunglasses' },
  { id: 'chair', group: 'idle', label: 'Deck chair' },
  { id: 'think', group: 'idle', label: 'Thinks' },
  { id: 'pests', group: 'idle', label: 'Bugs and glitches' },   // they turn up for it
  { id: 'babies', group: 'idle', label: 'Has babies', needs: design => !!design.babies },
  // Pointer play (pointer.js): when the pointer idles near it, it plays with it its own way ("pointer"
  // in its "moves") or the shared one. On only where it fits ("does" in the design: Neko, Cursor, ...).
  { id: 'pointer', group: 'idle', label: 'Plays with the pointer', on: false },
  // Everything it does because of snow, where the host has weather (engine/weather/moves.js): catching a flake, snowballs.
  { id: 'weather', group: 'idle', label: 'Plays in the snow' },

  { id: 'nap', group: 'sleep', label: 'Naps when you\'re away' },
  { id: 'bed', group: 'sleep', label: 'Sleeps in a bed', needs: design => sleepStyle(design) === 'bed' || !!ability(sleepStyle(design))?.bed },   // or its own way of sleeping uses one (a cat curls up on it)

  // Games have a part each companion can play; the menu shows a game's parts on one row ("part").
  { id: 'party.host', group: 'together', label: 'Throws parties', part: 'Throws them', on: false },
  { id: 'party.join', group: 'together', label: 'Joins parties', part: 'Joins in' },
  // Fights (fights.js): a duel with another, now and then, and rarely turning evil.
  { id: 'fight.duel', group: 'together', label: 'Fights others', part: 'Fights' },
  { id: 'fight.evil', group: 'together', label: 'Can turn evil', part: 'Can turn evil', on: false },

  { id: 'dance.bounce', group: 'dance', label: 'Bounce' },
  { id: 'dance.wave', group: 'dance', label: 'Wave' },
  { id: 'dance.sway', group: 'dance', label: 'Sway' },
  { id: 'dance.step', group: 'dance', label: 'Step' },
  { id: 'dance.turn', group: 'dance', label: 'Turn' },
  { id: 'dance.jumpy', group: 'dance', label: 'Jumpy' },
  { id: 'dance.spin', group: 'dance', label: 'Spin', needs: design => design.moves?.walk === 'roll' },
  { id: 'dance.chomp', group: 'dance', label: 'Chomp', needs: canOpen },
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
const NO_SWITCH = new Set(ALWAYS.map(a => a.id));
export const hasSwitch = id => !NO_SWITCH.has(id);

const BY_ID = new Map([...ACTIONS, ...ALWAYS].map(a => [a.id, a]));

// An action by id: one from the list, or one of the design's own ways to travel, things to do or dances.
function actionOf(design, id) {
  if (BY_ID.has(id)) return BY_ID.get(id);
  if (ownTravel(design).includes(id)) return { id, group: 'travel', label: ability(id)?.label || id, own: true };
  if (ownIdle(design).includes(id)) return { id, group: 'idle', label: ability(id)?.label || id, own: true };
  if (ownDance(design).includes(id)) return { id, group: 'dance', label: ability(id)?.label || id, own: true };
  return null;
}

// Whether a design could do it at all (has a bed, can open up, doesn't say it never does it),
// whatever the settings say.
export function possible(design, id) {
  const action = actionOf(design, id);
  return !!action && !design.moves?.no?.includes(id) && (!action.needs || action.needs(design));
}

// The actions a design can do at all, in the list's order, its own ways to travel first and its
// own things to do and dances last.
export const actionsFor = design => [...ownTravel(design).map(id => actionOf(design, id)), ...ACTIONS.filter(a => possible(design, a.id)),
  ...[...ownIdle(design), ...ownDance(design)].map(id => actionOf(design, id))];

// On unless set otherwise: a general way to travel starts off for a companion with its own ways.
const onByDefault = (design, action) => (action.general && ownTravel(design).length ? false : action.on ?? true);

// Does this companion do it (by default, or as the person set it)? No for what it can't do at all, also
// another companion's own way: a move several share asks about each one's (tools/catalog.test.mjs
// checks that every action the code asks about is there).
export function can(me, id) {
  if (!possible(me.design, id)) return false;
  return !hasSwitch(id) || (me.does?.[id] ?? me.design.does?.[id] ?? onByDefault(me.design, actionOf(me.design, id)));
}

// What it would do without the person's settings.
export function canByDefault(design, id) {
  if (!possible(design, id)) return false;
  return !hasSwitch(id) || (design.does?.[id] ?? onByDefault(design, actionOf(design, id)));
}
