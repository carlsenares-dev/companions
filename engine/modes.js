import { ability } from './abilities.js';

// A screen opts in once, when its runtime starts. Times in this table
// are minutes, except wake (seconds). A null interval means never.
export const MODES = {
  ambient: { rest: 8, fidget: 2.5, own: .04, many: true, largest: 'small', turn: 'small', medium: 0, far: 0, wait: 1, ball: null, party: null, duel: null, evil: null, bugs: 0, babies: 0, pointer: false, snow: false, back: 20, tired: 5, wake: 60 },
  relaxed: { rest: 3, fidget: 1.5, own: .07, many: true, largest: 'medium', turn: 'medium', medium: .25, far: .25, wait: 1, ball: [12, 20], party: null, duel: null, evil: null, bugs: 0, babies: 0, pointer: true, snow: 'rarely', back: 20, tired: 5, wake: 20 },
  lively: { rest: 1, fidget: 1, own: .12, many: false, largest: 'big', turn: 'big', medium: 1, far: 1, wait: 1, ball: [6, 10], party: [20, 30], first: 5, duel: [30, 60], evil: null, bugs: 1, babies: 1, pointer: true, snow: 'rarely', back: null, tired: 5, wake: 5 },
  wild: { rest: .55, fidget: .8, own: .3, many: false, largest: 'big', turn: null, medium: 1, far: 1, wait: .5, ball: [2, 4], party: [2, 4], duel: [4, 6], evil: 15, bugs: 3, babies: 3, pointer: true, snow: 'rarely', back: null, tired: null, wake: 5 },
};
const order = Object.keys(MODES);
export const screenMode = { mode: null, cast: [] };
export function setMode(mode, cast = []) {
  screenMode.mode = order.includes(mode) ? mode : null;
  screenMode.cast = cast;
}
export const modeOf = me => screenMode.mode && (order.includes(me?.mode) ? me.mode : screenMode.mode);
const stricter = (a, b) => order.indexOf(a) < order.indexOf(b) ? a : b;
export function strictest(members, screen = false, first = 'wild') {
  let mode = screen ? stricter(first, screenMode.mode) : first;
  for (const me of members) mode = stricter(mode, modeOf(me));
  return mode;
}

export function rhythm(me) {
  const row = MODES[modeOf(me)];
  if (!row?.many) return row;
  const n = screenMode.cast.reduce((sum, o) => sum + !o.atHome, 0);
  return n > 4 ? { ...row, rest: row.rest * n / 4, own: row.own * 4 / n } : row;
}

const sizes = {
  shuffle: 'small', near: 'small', far: 'big', wander: 'small', chair: 'small',
  bug: 'big', glitch: 'big', babies: 'big', shareBed: 'medium', giveBed: 'medium', dream: 'medium',
  alarm: 'big', wake: 'medium', startle: 'medium', quake: 'big', lateReply: 'small', cheer: 'medium',
  'party.host': 'big', 'party.join': 'big', 'basketball.throw': 'medium', 'fight.duel': 'big',
  help: 'big', watch: 'small', 'fight.evil': 'big', hunt: 'big', flee: 'big',
  snowball: 'medium', snowFight: 'big', snowman: 'big', up: 'medium',
  offer: 'medium', stack: 'medium', tease: 'medium', throw: 'medium', flake: 'small',
  firstFlakes: 'small', shower: 'small',
};
const snow = new Set(['snowball', 'snowFight', 'snowman', 'up', 'offer', 'stack', 'tease', 'throw', 'flake', 'firstFlakes']);
const switches = { bug: 'pests', glitch: 'pests', help: 'fight.duel', hunt: 'fight.evil', shareBed: 'bed', giveBed: 'bed' };
export const switchOf = what => what.snow || snow.has(what.id) ? 'weather' : switches[what.id] ?? what.id;
const rank = { small: 1, medium: 2, big: 3 };
export const louder = (a, b) => (rank[a] ?? 0) > (rank[b] ?? 0);
export const events = new Set(['party.host', 'party.join', 'fight.duel', 'fight.evil', 'help', 'watch', 'hunt', 'flee']);
export const unpaced = new Set(['nap', 'bed', 'down', 'shuffle', 'near', 'far', 'travel', 'leave']);
export function sizeOf(me, what, count = 1) {
  const { id, size } = what;
  if (count > 2 && !['watch', 'help'].includes(id)) return 'big';
  if (size) return size;
  if (id === 'pointer') return ability(me?.design?.moves?.pointer)?.pointer?.size ?? 'big';
  if (id === 'company' && what.snow) return 'medium';
  const value = sizes[id] ?? (what.snow ? ability(id)?.snowSize : ability(id)?.size);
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
