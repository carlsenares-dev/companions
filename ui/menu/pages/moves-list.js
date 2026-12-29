// What stands on a companion's tab Moves, as plain data: each of its moves in the group it belongs to. Where one stands is said by the
// catalog and its design, never by what it's called: its own ways to travel, its own things to do, its attacks, and the actions
// everybody has, by their ids below. Every switch has one place and every Show me can be played from here, which
// tools/menu-moves.test.mjs holds for all companions: an action that is new in engine/catalog.js needs a place in here.
import { actionsFor, attackMoves, attacksOn, can, canByDefault, eventOf, hasSwitch } from '../../../engine/catalog.js';
import { ability, readyUltras } from '../../../engine/abilities.js';
import { isPlayName } from '../../../engine/plays-here.js';
import { asChosen } from '../../../engine/settings.js';
import { actionName, attackMoveName, attackName, sleepName, walkName } from '../../content.js';
import { t } from '../../strings.js';
import { turn } from '../../turn.js';

// (File basketball has no switch, and everybody plays it. It's shown where the files go.)
const BASKETBALL = 'recycle-bin';
// Where a host's own rows go (`rows` in menu.js): their groups are those of the catalog.
const THEIRS = { walk: [], sleep: ['sleep'], travel: ['travel'], free: ['idle'], dances: ['dance'], attacks: ['fight'], basics: ['games'] };

// Which moments of an animation somebody made for it (engine/play-moments.js) belong in which group, and the group of a moment.
const MOMENTS = { walk: ['walk', 'fly', 'hop'], sleep: ['sleep'], travel: ['travel'], free: ['idle', 'pointer'], dances: ['dance'], attacks: ['fight', 'attack', 'win', 'lose'] };
export const groupWith = moment => Object.keys(MOMENTS).find(key => MOMENTS[key].includes(moment)) ?? null;

// The groups, in their order, also those with nothing in them: { key, title, moments, rows }.
//   moments   which of the animations somebody made for it belong in there, by the moment they play in (engine/play-moments.js)
// A row is a move:
//   id        its switch (engine/catalog.js), or a name for what has none
//   key       its Show me (runtime/showme.js). Or run(), for a row of the host's
//   label     what it's called
//   on        whether it does it by itself, as it was chosen
//   isSwitch  whether that can be chosen. What it always does has none: how it walks, how it sleeps, its only attack
//   locked    why it can't be changed now
//   words     what else there is to say about it, in a few words
//   special   its last resort
export function movesOf(runtime, me, theirs = []) {
  const { design } = me, { id } = design, chosen = asChosen(me), { events } = runtime.getOptions(), keys = new Set(runtime.showMe.list(id).map(({ key }) => key));
  const actions = actionsFor(design).filter(action => hasSwitch(action.id) && !(action.own && isPlayName(action.id)));     // (those somebody made: moves-own.js)
  const always = (name, key, label) => ({ id: name, key, label, on: true });
  function habit(action) {
    const isOff = events[eventOf(action.id)] === false;
    return { id: action.id, key: action.id === 'pests' ? 'pests:bug' : action.id, label: actionName(action), on: can(chosen, action.id), isSwitch: true, ...(action.general && { general: true }), ...(isOff && { locked: t('moves.offForAll'), words: t('moves.offForAll') }) };
  }
  const own = group => actions.filter(action => action.own && action.group === group).map(habit);
  const these = (...ids) => ids.map(one => actions.find(action => action.id === one)).filter(Boolean).map(habit);
  // The general ways to travel, where it can go by them: one that somebody made, with ways of its own, starts without them.
  const general = startsWithIt => actions.filter(action => action.general && canByDefault(design, action.id) === startsWithIt).map(habit);

  const several = attackMoves(design), left = attacksOn(chosen).map(one => one.id);
  const attacks = several.length ? several.map(one => ({ id: one.id, key: one.id, label: attackMoveName(one), on: left.includes(one.id), isSwitch: true, locked: left.length === 1 && left[0] === one.id ? t('moves.keepOne') : null }))
    : [always('attack', 'pests:bug', attackName(design))];
  const [ultra] = readyUltras(design), last = ultra ? [{ ...always('ultra', 'fight.ultra', actionName({ id: ultra, label: ability(ultra)?.label ?? ultra, own: true })), words: t('moves.losing'), special: true }] : [], beds = always('beds', 'fight.beds', t('moves.beds'));       // (of the player skins)
  const ball = id === BASKETBALL ? ['basketball.throw', 'basketball.catch'].map(key => always('basketball', key, t('playsBasketball'))) : [];

  return [
    { key: 'walk', title: t('moves.walk'), rows: [always('walk', 'near', walkName(design))] },
    { key: 'sleep', title: t('editor.sleep'), rows: [always('sleep', 'nap', sleepName(design))] },
    { key: 'travel', title: t('moves.travel'), rows: [...own('travel'), ...general(true)] },
    { key: 'free', title: t('moves.free'), rows: [...own('idle'), ...these('babies', 'pointer'), ...ball] },
    // (The dances everybody has are danced at parties, and none has a switch of its own.)
    { key: 'dances', title: t('editor.when.dance'), rows: these('party.join', 'party.host') },
    { key: 'attacks', title: t('moves.attacks'), rows: [...attacks, ...these('fight.duel'), beds, ...last] },
    { key: 'basics', title: t('moves.basics'), rows: [...these('wander', 'lounge', 'lean', 'text', 'sunglasses', 'chair', 'think'), ...general(false), ...these('pests', 'fight.evil', 'weather', 'bed')] },
    // (What this host has no Show me for isn't there at all: snow, without the weather.)
  ].map(group => ({ ...group, moments: MOMENTS[group.key] ?? [], rows: [...group.rows.filter(({ key }) => keys.has(key)), ...hostRows(theirs, group.key)] }));
}
const hostRows = (theirs, group) => theirs.flatMap(({ group: its, label, buttons = [] }, i) => (THEIRS[group].includes(its) ? buttons.map((button, at) => ({ id: `host:${i}:${at}`, label: buttons.length > 1 ? `${label}: ${button.label}` : label, on: true, run: button.run })) : []));

// What a press on a switch changes among its `does` (does.set): that one, and with an attack those that came later, which are written down
// with it as they are (turn).
export function pressed(me, { id }, on) {
  const { design } = me, { does } = asChosen(me), change = {}, now = { ...does }, attacks = attackMoves(design);
  turn(design, now, id, on);
  change[id] = now[id] ?? null;
  for (const one of attacks) if (one.move.later && now[one.id] !== does[one.id]) change[one.id] = now[one.id];
  // (With every single attack saved as off all of them count, attacksOn. Then one that is switched off leaves the others on.)
  if (!on && attacks.some(one => one.id === id) && attacks.every(one => !can(asChosen(me), one.id))) for (const one of attacks) if (one.id !== id) change[one.id] = one.move.later || null;
  return change;
}
