// Needed only on a screen that starts with a mode. Web pages fetch this
// before the first companion is made. Other hosts have it from the start.
import { ability } from './abilities.js';
import { forEveryone, offFor } from './catalog.js';
import { clockNow } from './clock.js';
import { keepsStill } from './activity.js';
import { env, pick } from './core.js';
import { modeOf, order, screenMode } from './modes.js';
import { isPlayName, playsFor } from './plays-here.js';

export const loadModeRules = null;

// Times are minutes, except wake (seconds). A null interval means never. `far`: how often one trip goes far. `steps`: it gets to
// places far away in steps instead (mode-steps.js).
export const MODES = {
  ambient: { rest: 8, fidget: 2.5, own: .04, many: true, largest: 'small', turn: 'small', medium: 0, far: 0, steps: true, wait: 1, ball: null, party: null, duel: null, evil: null, bugs: 0, babies: 0, pointer: false, snow: false, back: 20, tired: 5, wake: 60 },
  relaxed: { rest: 3, fidget: 1.5, own: .07, many: true, largest: 'medium', turn: 'medium', medium: .25, far: .25, wait: 1, ball: [12, 20], party: null, duel: null, evil: null, bugs: 0, babies: 0, pointer: true, snow: 'rarely', back: 20, tired: 5, wake: 20 },
  lively: { rest: 1, fidget: 1, own: .12, many: false, largest: 'big', turn: 'big', medium: 1, far: 1, wait: 1, ball: [6, 10], party: [20, 30], first: 5, duel: [30, 60], evil: null, bugs: 1, babies: 1, pointer: true, snow: 'rarely', back: null, tired: 5, wake: 5 },
  wild: { rest: .55, fidget: .8, own: .3, many: false, largest: 'big', turn: null, medium: 1, far: 1, wait: .5, ball: [2, 4], party: [2, 4], duel: [4, 6], evil: 15, bugs: 3, babies: 3, pointer: true, snow: 'rarely', back: null, tired: null, wake: 5 },
};
const rank = { small: 1, medium: 2, big: 3 };
export const louder = (a, b) => (rank[a] ?? 0) > (rank[b] ?? 0);
export const modeWait = () => MODES[screenMode.mode].wait;

// A life nap can span three runs: going to bed, sharing, and sleeping alone.
// Only those two handovers keep its first wake signal across startRun.
const carrying = new WeakSet();
function begin(me) {
  if (modeOf(me)) return me.napState ??= { since: clockNow(), wakeAt: null };
}
function carry(me) {
  const nap = begin(me);
  if (!nap) return;
  if (me.wakeRequest) nap.wakeAt = clockNow();
  carrying.add(me);
}
// A failed approach can leave it just as tired on the very next frame.
// Only the end of the whole nap counts, across both shared-bed handovers.
function finish(me) {
  if (!me.napState) return;
  if (!me.napState.slept) me.napLater = clockNow() + 60000;
  delete me.napState;
}
function signal(type, now, did, travelled) {
  const { cast } = screenMode;
  if (!screenMode.mode || !cast.some(me => me.napState)) return;
  if (type !== 'key' && !(type === 'move' && did && travelled(2000, now) > 600 * env.unit)) return;
  const taken = new Set();
  for (const me of cast) {
    const at = me.napState?.wakeAt;
    if (at != null) taken.add(Math.floor(at / 1000));
  }
  for (const me of cast) {
    const nap = me.napState;
    if (!nap || nap.wakeAt != null) continue;
    const span = MODES[modeOf(me)].wake;
    const draw = span ? 1 + Math.floor(Math.random() * span) : 0;
    const second = Math.floor(now / 1000);
    let delay = draw;
    for (let d = 1; d < span && taken.has(second + delay); d++) {
      if (draw - d >= 1 && !taken.has(second + draw - d)) delay = draw - d;
      else if (draw + d <= span && !taken.has(second + draw + d)) delay = draw + d;
    }
    nap.wakeAt = now + delay * 1000;
    taken.add(second + delay);
  }
}
export const naps = {
  begin, carry, signal,
  group(decision) {
    if (decision.what.id === 'shareBed') decision.members.forEach(carry);
  },
  after(me, ordinary) {
    const row = MODES[modeOf(me)];
    if (row && me.napLater && clockNow() < me.napLater) return Infinity;
    return !row ? ordinary : row.tired == null ? Infinity : Math.max(ordinary, row.tired * 60000);
  },
  asleep(me) { if (me.napState && !me.lost) me.napState.slept = true; },
  cut(me) { if (!carrying.delete(me)) finish(me); },
  end(g, nap) { if (nap && g.n === g.me.gen && g.me.napState === nap) finish(g.me); },
  awake(me, nap) { return me.wakeRequest || nap.wakeAt != null && clockNow() >= nap.wakeAt; },
};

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
  jetpack: 'medium', jetpackOld: 'medium', parachute: 'medium', wormhole: 'medium', hook: 'big', skywindows: 'big',
  shuffle: 'small', near: 'small', wander: 'small', chair: 'small', think: 'small', watch: 'small', lateReply: 'small', shower: 'small',
  shareBed: 'medium', giveBed: 'medium', dream: 'medium', wake: 'medium', startle: 'medium', cheer: 'medium', 'basketball.throw': 'medium',
};
const snow = {
  snowball: 'medium', snowFight: 'big', snowman: 'big', up: 'medium', offer: 'medium',
  stack: 'medium', tease: 'medium', throw: 'medium', flake: 'small', firstFlakes: 'small',
};
const switches = { bug: 'pests', glitch: 'pests', help: 'fight.duel', hunt: 'fight.evil', shareBed: 'bed', giveBed: 'bed' };
const switchOf = ({ id, snow: play }) => play || snow[id] ? 'weather' : switches[id] ?? id;
export const events = new Set(['party.host', 'party.join', 'fight.duel', 'fight.evil', 'help', 'watch', 'hunt', 'flee']);

function pictureSize(me, id) {
  const player = playsFor(me.design), play = player.playOf(me, id);
  if (play?.as !== 'idle' && play?.as !== 'travel') return;
  const rounds = play.as === 'idle' ? play.times : 1;
  if (player.roundMs(play) * rounds > 20000) return 'medium';
  const edges = player.edgesIn(me, play);
  const { bw, bh, leg } = me.shapes[play.view === 'side' ? 'side' : 'normal'];
  const height = bh + leg, left = Math.floor(bw / 2), right = bw - left;
  // Allow one body's width or height beyond the body on each side.
  return edges && edges.left <= left + bw && edges.right <= right + bw &&
    edges.up <= 2 * height && edges.down <= height ? 'small' : 'medium';
}

export function sizeOf(me, what, count = 1) {
  const { id, size } = what;
  if (count > 2 && !['watch', 'help'].includes(id)) return 'big';
  if (size) return size;
  if (id === 'pointer') {
    const own = ability(me?.design?.moves?.pointer)?.pointer;
    return own ? own.size ?? 'big' : 'medium';
  }
  if (id === 'company' && what.snow) return 'medium';
  const drawn = !what.snow && me?.design?.plays?.length && id && isPlayName(id) ? pictureSize(me, id) : undefined;
  const value = snow[id] ?? sizes[id] ?? (what.snow ? ability(id)?.snowSize : drawn ?? ability(id)?.size);
  if (!Array.isArray(value)) return value ?? 'big';
  return count > 1 ? value[1] : value[0] ?? value[1];
}

export function pointerAllowed(mode, size) {
  const row = MODES[mode];
  if (mode === 'ambient' && screenMode.events?.pointerCalm === 'on') return !louder(size, 'medium');
  return row.pointer && !louder(size, row.largest);
}

export function pointerRecord(record) {
  for (let r = record; r; r = r.outer) if (r.id === 'pointer' && !r.asked) return r;
}

// Roll at the draw or when a small move asks to grow. Meetings use the friends' clock.
export function losesRoll(decision, paired = false) {
  if (decision.size !== 'medium' || decision.asked || paired || decision.members.length !== 1) return false;
  const [me] = decision.members;
  const share = MODES[modeOf(me)]?.medium ?? 1;
  if (share >= 1 || ability(decision.what.id)?.size?.[0] === null) return false;
  return Math.random() >= share;
}

export function quietOne(me, ways, admit) {
  const choices = ways.map(id => admit(me, { id, turn: true })).filter(d => d?.size === 'small');
  return choices.length ? pick(choices) : admit(me, 'look');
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

// Whether a mode never has something of that size, whoever does it.
export function outside(mode, id, size) {
  const row = MODES[mode];
  return !size || (id === 'pointer' ? !pointerAllowed(mode, size) : louder(size, row.largest)) ||
    ['fight.evil', 'hunt', 'flee'].includes(id) && !row.evil;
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
  if (outside(mode, id, size)) return 'mode';
  if (id === 'pointer' && screenMode.cast.some(o => o !== me &&
      (mode === 'ambient' || modeOf(o) === 'ambient' || screenMode.mode === 'ambient') &&
      pointerRecord(doing(o)))) return 'turn';
  const owner = outer?.turn?.owner;
  if (size === 'big' && screenMode.events?.waiting && !owner?.event && !events.has(id)) return 'turn';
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
