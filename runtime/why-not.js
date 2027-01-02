// Why a companion doesn't do something by itself, without playing it: what a menu says beside the move. It asks the
// same rules that decide when the time comes (engine/catalog.js, engine/mode-rules.js), of what was chosen for it.
// It works on a runtime that never starts. What it takes and gives: runtime/README.md.
//
// That is about ids of the catalog and a mode as it comes. What is asked by the names of what a mode can switch (`idle:juggle`), and
// what a person changed about the modes, is in mode-questions.js. Both are given to the runtime from here.
import { EVENTS, attackMoves, attacksOn, can, eventOf, forEveryone, offFor, ownTravel, possible, readyTravel, walkStyle } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { hasOwn, rankOf } from '../engine/mode-trips.js';
import { quietWay, smallWay } from '../engine/mode-steps.js';
import { STILL, keepsStill, pace } from '../engine/activity.js';
import { asChosen } from '../engine/settings.js';
import { modeOf, order, screenMode } from '../engine/modes.js';
import { row, events, louder, outside, pointerAllowed, sizeOf } from '../engine/mode-rules.js';
import { isOn } from '../engine/mode-verdict.js';
import { playsFor } from '../engine/plays-here.js';
import { GENERAL_WAYS, wayDown } from '../engine/travel.js';
import { createModeQuestions, endModes, setModes } from './mode-questions.js';

const FIGHTS = ['fight.duel'], ATTACKS = ['pests', ...FIGHTS], DANCES = ['party.join', 'party.host'];      // (one turned evil only fights where they do anyway)
// What only comes with something else: it's out when all of that is. (win, lose, fight, dance: the moments of animations
// that somebody made, engine/play-moments.js.)
const WITH = {
  walk: [], fly: [], hop: [], sleep: ['nap'], bed: ['nap'], dance: DANCES, basketball: ['basketball.throw'],
  attack: ATTACKS, fight: FIGHTS, win: FIGHTS, lose: FIGHTS, ultra: FIGHTS, beds: FIGHTS,
};
const SWITCHED = new Set(['bed']);                              // (those of them that have a switch as well)
// How it rests and where: no mode has a say in that.
const RESTS = new Set(['lounge', 'lean', 'text', 'sunglasses']);
const GAMES = ['basketball.throw', 'basketball.catch'];
const catches = id => (id === GAMES[1] ? GAMES[0] : id);       // (a game has one size, whoever throws)
// They take turns on the whole screen, so the screen's mode has to have them too.
const together = id => events.has(id) || GAMES.includes(id);

const playName = (design, { id }) => `${design.id}.${id}`;         // (as in engine/play-pictures.js, which only those with drawn ones load)

export function createWhyNot({ all, isReady, snowsIn }) {
  // Whether a mode leaves it out, for this one (null: for whoever there is).
  function leavesOut(mode, id, me, chosen) {
    if (id === 'nap') return !row(mode).may.naps;
    if (id === 'weather' || RESTS.has(id)) return false;
    if (!outside(mode, id, sizeOf(me, { id: id === 'pests' ? 'bug' : catches(id) }))) return false;
    if (!me) return true;
    // A short trip can be small where the way itself isn't (measure in engine/mode-trips.js), and a fall comes in every mode.
    // (Asked as if it were on: what is switched off is said besides.)
    const way = readyTravel(me.design).includes(id) && ability(id), short = way && (way.smallTrip || walkStyle(me.design) === 'none' && way.travel);
    const on = { ...chosen, does: { ...chosen.does, [id]: true } };
    return !short && id !== wayDown(on) && !(row(mode).travel.steps ? ownTravel(me.design).includes(id) && smallWay(id) : row(mode).travel.back && waysBack(me, on).includes(id));
  }
  // The ways that bring it back up when it has been on the floor for long: the first there are, whatever the mode (rescueWays in engine/mode-trips.js).
  // (In Ambient it goes in steps, by those of its own ways that are small enough: engine/mode-steps.js.)
  function waysBack(me, chosen) {
    const { design } = me, own = ownTravel(design).filter(id => can(chosen, id) && ability(id)?.travel && !ability(id).down);
    const general = GENERAL_WAYS.up.map(([id]) => id).filter(id => can(chosen, id) || !hasOwn(me) && chosen.does[id] !== false && !design.moves?.no?.includes(id));
    const quiet = quietWay(chosen).name, ranks = new Map([...own, ...general].map(id => [id, rankOf(id, sizeOf(me, { id }))]));
    if (hasOwn(me) && !(Math.min(...ranks.values()) <= 2)) return [quiet];
    const first = Math.min(...ranks.values());
    return [...ranks.keys()].filter(id => ranks.get(id) === first);
  }

  // What stands against one of the actions: { one, everyone, mode }.
  function against(id, { me, chosen, own, screen }) {
    const one = !!me && (offFor(chosen, id) || eventOf(id) === null && possible(chosen.design, id) && !can(chosen, id));
    let everyone = forEveryone(id) === false || (pace.gatherings === 'never' && together(id)), mode = null;
    if (id === 'weather') everyone ||= !snowsIn(screen);
    if (screen) {
      mode = together(id) && leavesOut(screen, id, me, chosen) ? screen : leavesOut(own, id, me, chosen) ? own : null;
      // Whether they play with the pointer in Ambient is a choice of its own there.
      if (id === 'pointer' && mode === 'ambient' && screen === 'ambient' && !pointerAllowed(mode, 'small')) {
        everyone = true;
        if (!louder(sizeOf(me, { id }), 'medium')) mode = null;
      }
    }
    return { one, everyone, mode };
  }

  // Of what comes with others: nothing as long as one of them can come, else all that is against them.
  function withOthers(ids, who) {
    const found = ids.map(id => against(id, who)), out = found.length > 0 && found.every(it => it.one || it.everyone || it.mode);
    return { one: out && found.some(it => it.one), everyone: out && found.some(it => it.everyone), mode: out ? found.find(it => it.mode)?.mode ?? null : null };
  }

  function answer(...found) {
    const mode = found.find(it => it.mode)?.mode;
    return [...(found.some(it => it.one) ? [{ why: 'one' }] : []), ...(found.some(it => it.everyone) ? [{ why: 'everyone' }] : []), ...(mode ? [{ why: 'mode', mode }] : [])];
  }

  function whyNot(id, what, { mode, screen = modeOf() } = {}) {
    if (typeof what !== 'string' || mode && mode !== STILL && !order.includes(mode)) return null;
    if (!screenMode.mode) {                                     // (this runtime has no modes: only Still counts)
      screen = null;
      if (mode !== STILL && mode !== null) mode = undefined;
    } else if (!order.includes(screen)) return null;
    if (what === 'weather' && snowsIn(screen) === null) return null;
    if (id === null) {
      const ids = Object.hasOwn(EVENTS, what) ? EVENTS[what] : what === 'basketball' ? GAMES : what === 'weather' ? [what] : null;
      return ids && answer(withOthers(ids, { me: null, own: screen, screen }));
    }
    const me = all[id];
    if (!me || !isReady(id)) return null;
    const chosen = asChosen(me), { design } = me;
    const attack = attackMoves(design).find(one => one.id === what), its = Object.hasOwn(WITH, what);
    if (!attack && (!its || SWITCHED.has(what)) && !possible(design, what)) return null;
    if (what === 'basketball' && !GAMES.some(part => possible(design, part))) return null;
    // An animation that somebody drew. One whose pictures don't go with its skin now rests, and can't be measured.
    const play = design.plays?.find(one => playName(design, one) === what);
    if (play && !playsFor(design).playOf(me, what)) return null;
    if (mode === undefined ? keepsStill(me) : mode === STILL) return [{ why: STILL }];
    const who = { me, chosen, screen, own: screen && ((mode === undefined ? order.includes(me.mode) && me.mode : mode) || screen) };
    if (attack) {
      // Some are only for a duel, as long as another is on that goes for bugs, and all are when somebody drew one for those (attackOf in engine/acts.js).
      const on = attacksOn(chosen), duels = attack.move.pest === 0 && on.some(one => one.move.pest !== 0) || playsFor(design)?.playNow(me, 'attack');
      return answer({ one: !on.some(one => one.id === what) }, withOthers(duels ? FIGHTS : ATTACKS, who));
    }
    if (its) return answer(withOthers(WITH[what], who), SWITCHED.has(what) ? { one: offFor(chosen, what) } : {});
    if (['dance', 'fight'].includes(play?.as)) return answer({ one: !can(chosen, what) }, withOthers(WITH[play.as], who));
    return answer(against(what, who));
  }
  return createModeQuestions({ all, isReady, snowsIn, before: whyNot });
}
// (They hang on this one name: that is all there is of this file where a page has no modes.)
Object.assign(createWhyNot, { setModes, endModes, isOn });
