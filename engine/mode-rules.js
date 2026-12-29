// Needed only on a screen that starts with a mode. Web pages fetch this
// before the first companion is made. Other hosts have it from the start.
import { ability } from './abilities.js';
import { forEveryone, offFor } from './catalog.js';
import { clockNow } from './clock.js';
import { keepsStill } from './activity.js';
import { louder, MODES, modeOf, order, screenMode } from './modes.js';

export const loadModeRules = null;

const stricter = (a, b) => order.indexOf(a) < order.indexOf(b) ? a : b;
export function strictest(members, screen = false, first = 'wild') {
  let mode = screen ? stricter(first, screenMode.mode) : first;
  for (const me of members) mode = stricter(mode, modeOf(me));
  return mode;
}

// A probe needs no copy of the group. Repeated members change neither
// the Still check nor the strictest mode. Include the owner of a borrowed turn.
function groupMode(me, what, others, outer) {
  const by = what.by ?? outer?.by, owner = outer?.turn?.owner;
  if (keepsStill(me) || keepsStill(by) || others.some(keepsStill)) return null;
  let mode = strictest(others, events.has(what.id), modeOf(me));
  if (by) mode = stricter(mode, modeOf(by));
  for (let r = outer; r; r = r !== owner ? owner : null) {
    for (const member of r.runs.keys()) {
      if (keepsStill(member)) return null;
      mode = stricter(mode, modeOf(member));
    }
  }
  return mode;
}

export function rhythm(me) {
  const row = MODES[modeOf(me)];
  if (!row?.many) return row;
  const n = screenMode.cast.reduce((sum, o) => sum + !o.atHome, 0);
  return n > 4 ? { ...row, rest: row.rest * n / 4, own: row.own * 4 / n } : row;
}

// Only exceptions to the big default. An ability supplies its own size.
const sizes = {
  jetpack: 'medium', parachute: 'medium', wormhole: 'medium', hook: 'big', skywindows: 'big',
  shuffle: 'small', near: 'small', wander: 'small', chair: 'small', watch: 'small', lateReply: 'small', shower: 'small',
  shareBed: 'medium', giveBed: 'medium', dream: 'medium', wake: 'medium', startle: 'medium', cheer: 'medium', 'basketball.throw': 'medium',
};
const snow = {
  snowball: 'medium', snowFight: 'big', snowman: 'big', up: 'medium', offer: 'medium',
  stack: 'medium', tease: 'medium', throw: 'medium', flake: 'small', firstFlakes: 'small',
};
const switches = { bug: 'pests', glitch: 'pests', help: 'fight.duel', hunt: 'fight.evil', shareBed: 'bed', giveBed: 'bed' };
const switchOf = ({ id, snow: play }) => play || snow[id] ? 'weather' : switches[id] ?? id;
export const events = new Set(['party.host', 'party.join', 'fight.duel', 'fight.evil', 'help', 'watch', 'hunt', 'flee']);
export function sizeOf(me, what, count = 1) {
  const { id, size } = what;
  if (count > 2 && !['watch', 'help'].includes(id)) return 'big';
  if (size) return size;
  if (id === 'pointer') return ability(me?.design?.moves?.pointer)?.pointer?.size ?? 'big';
  if (id === 'company' && what.snow) return 'medium';
  const value = snow[id] ?? sizes[id] ?? (what.snow ? ability(id)?.snowSize : ability(id)?.size);
  if (!Array.isArray(value)) return value ?? 'big';
  return count > 1 ? value[1] : value[0] ?? value[1];
}

// Only the two life draws roll. A meeting uses the friends' clock,
// including a script whose only way is with a friend.
export function losesRoll(decision, paired = false) {
  if (decision.size !== 'medium' || decision.asked || paired || decision.members.length !== 1) return false;
  const [me] = decision.members;
  if (modeOf(me) !== 'relaxed' || ability(decision.what.id)?.size?.[0] === null) return false;
  return Math.random() >= MODES.relaxed.medium;
}

export const takesTurn = what => what.turn ?? (!!ability(what.id)?.idle || ['bug', 'glitch', 'babies', 'shareBed', 'giveBed', 'dream', 'party.host', 'basketball.throw', 'fight.duel', 'fight.evil', 'hunt'].includes(what.id));

// A script can ask for more room before it finds its partner. Adding
// the partner must still fit the part that was already approved.
export function sizeWith(me, what, others, outer) {
  const joining = others.length && outer?.id === what.id;
  const count = joining ? new Set([...outer.runs.keys(), ...others]).size : 1 + others.length;
  const size = sizeOf(me, what, count);
  return joining && size && louder(outer.size, size) ? outer.size : size;
}

export function modeRefusal(me, what, others, outer, doing, last) {
  const { id } = what;
  const mode = groupMode(me, what, others, outer);
  if (!mode) return 'still';
  const key = switchOf(what);
  if (offFor(me, key) || others.some(o => key === 'weather' && offFor(o, key) || id === 'fight.duel' && offFor(o, id))) return 'one';
  if (forEveryone(key) === false) return 'all';
  const row = MODES[mode];
  const size = sizeWith(me, what, others, outer);
  if (!size || louder(size, row.largest) || id === 'pointer' && !row.pointer ||
      ['fight.evil', 'hunt', 'flee'].includes(id) && !row.evil) return 'mode';
  const owner = outer?.turn?.owner;
  if (!takesTurn(what) && !owner) return null;
  if (mode === 'ambient' && !what.raise && outer?.id !== id && clockNow() - last.get(me)?.get(id) < 600000) return 'mode';
  if (row.turn && !louder(row.turn, size)) {
    for (const o of screenMode.cast) {
      const other = doing(o)?.turn?.owner;
      if (other && other !== owner && !louder(row.turn, other.size)) return 'turn';
    }
  }
  return null;
}
