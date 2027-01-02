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

// What a mode is, in rows. Each field is for one question, so that one can be changed and leaves the others as they are:
//
//   on       what is switched on at first, out of the sizes and the events that a person can switch for a mode (mode-names.js has them, and
//            mode-verdict.js asks): { <size or event>: true or false }
//   may      what comes by itself: up to which size, as the abilities say theirs (largest: 'small', 'medium' or 'big'), and whether these do
//            at all: party, ball, duel, evil, babies, naps, pointer, snow
//   much     how much of it there is.
//            rest, fidget   how long they rest between two things and between two little moves, times the usual
//            own            how likely a little move is one of its own things. many: more than four of them share that, and rest longer
//            wait           how long until friends meet again, times the usual
//            medium         how often a medium thing that one does alone goes ahead (1: each time)
//            alone          of this size or louder only one thing at a time, on the whole screen (null: as they come)
//            again          minutes until somebody does the same thing once more (0: at once)
//            pointers       how many play with the pointer at the same time (null: as they come)
//   travel   how they get about, whatever they do there: a table of its own, TRAVEL below
//   clocks   when it comes: party, ball, duel and evil have one each, { every, first, after }, in minutes.
//            every          from one to the next, a number or [from, to] (null: never)
//            first          until the very first one on this screen (null: like every other)
//            after          until the first one after somebody switched it on there (null: nobody can)
//            gap            between the end of one and the start of any other
//            naps           { tired, wake }: minutes without anybody until they lie down (null: never), and the seconds within which they get up
//                           one after the other when somebody is back
//            snow           how often it snows (engine/weather), null: as it is chosen for everyone

// How they get about in a mode. What somebody does when it gets there has a size of its own, and so has each way in the menu (mode-sizes.js):
// neither says how far anybody goes.
//   limit      how loud a trip may be (WAYS, and how near it is: mode-trips.js). small: only to somewhere close by
//   far        how many of the trips to somewhere far are taken (0: none, 1: all)
//   steps      to somewhere far they go in small steps instead (mode-steps.js)
//   spreads    they go to where there is more room on the screen (spread.js): in steps, or in one trip, which `far` has no say in
//   alone      as in `much`, for a trip to another screen
//   leaves     whether they go to another screen by themselves
//   back       minutes on the floor until somebody looks for a place higher up (null: it doesn't by itself)
//   pointer    how loud a trip to the pointer may be (null: as the play itself is)
const TRAVEL = {
  ambient: { limit: 'small', far: 0, steps: true, spreads: true, alone: 'small', leaves: false, back: 20, pointer: 'small' },
  relaxed: { limit: 'medium', far: .25, steps: false, spreads: true, alone: 'medium', leaves: true, back: 20, pointer: null },
  lively: { limit: 'big', far: 1, steps: false, spreads: false, alone: 'big', leaves: true, back: null, pointer: null },
  wild: { limit: 'big', far: 1, steps: false, spreads: false, alone: null, leaves: true, back: null, pointer: null },
};
// How loud each way is that there is for everyone, wherever it leads (a short trip can be small all the same: mode-trips.js). One of its own
// says so itself ("size" in its ability).
const WAYS = { jetpack: 'medium', jetpackOld: 'medium', parachute: 'medium', wormhole: 'medium', hook: 'big', skywindows: 'big' };

// (Marked as free of side effects: a part of the website that asks for no row leaves it out.)
const ROWS = /* @__PURE__ */ (() => ({
  ambient: {
    on: { calm: true, playful: false, big: false, epic: false, parties: false, fights: false, bugs: false, evil: false, naps: true, pointer: false, snow: false },
    may: { largest: 'small', party: false, ball: false, duel: false, evil: false, babies: false, naps: true, pointer: false, snow: false },
    much: { rest: 8, fidget: 2.5, own: .04, many: true, wait: 1, medium: 0, alone: 'small', again: 10, pointers: 1 },
    travel: TRAVEL.ambient,
    clocks: {
      party: { every: null, first: null, after: null }, ball: { every: null, first: null, after: null },
      duel: { every: null, first: null, after: null }, evil: { every: null, first: null, after: null },
      gap: 5, naps: { tired: 5, wake: 60 }, snow: null,
    },
  },
  relaxed: {
    on: { calm: true, playful: true, big: false, epic: false, parties: false, fights: false, bugs: false, evil: false, naps: true, pointer: true, snow: true },
    may: { largest: 'medium', party: false, ball: true, duel: false, evil: false, babies: false, naps: true, pointer: true, snow: true },
    much: { rest: 3, fidget: 1.5, own: .07, many: true, wait: 1, medium: .25, alone: 'medium', again: 0, pointers: null },
    travel: TRAVEL.relaxed,
    clocks: {
      party: { every: null, first: null, after: null }, ball: { every: [12, 20], first: null, after: null },
      duel: { every: null, first: null, after: null }, evil: { every: null, first: null, after: null },
      gap: 5, naps: { tired: 5, wake: 20 }, snow: 'rarely',
    },
  },
  lively: {
    on: { calm: true, playful: true, big: true, epic: true, parties: true, fights: true, bugs: true, evil: false, naps: true, pointer: true, snow: true },
    may: { largest: 'big', party: true, ball: true, duel: true, evil: false, babies: true, naps: true, pointer: true, snow: true },
    much: { rest: 1, fidget: 1, own: .12, many: false, wait: 1, medium: 1, alone: 'big', again: 0, pointers: null },
    travel: TRAVEL.lively,
    clocks: {
      party: { every: [20, 30], first: 5, after: null }, ball: { every: [6, 10], first: null, after: null },
      duel: { every: [30, 60], first: null, after: null }, evil: { every: null, first: null, after: null },
      gap: 5, naps: { tired: 5, wake: 5 }, snow: 'rarely',
    },
  },
  wild: {
    on: { calm: true, playful: true, big: true, epic: true, parties: true, fights: true, bugs: true, evil: true, naps: false, pointer: true, snow: true },
    may: { largest: 'big', party: true, ball: true, duel: true, evil: true, babies: true, naps: false, pointer: true, snow: true },
    much: { rest: .55, fidget: .8, own: .3, many: false, wait: .5, medium: 1, alone: null, again: 0, pointers: null },
    travel: TRAVEL.wild,
    clocks: {
      party: { every: [2, 4], first: null, after: null }, ball: { every: [2, 4], first: null, after: null },
      duel: { every: [4, 6], first: null, after: null }, evil: { every: 15, first: null, after: null },
      gap: .75, naps: { tired: null, wake: 5 }, snow: 'rarely',
    },
  },
}))();
// The row of a mode, undefined for what is none (a screen without one).
export const row = mode => ROWS[mode];
// Whether it goes to where there is more room on the screen (spread.js).
export const spreads = me => !!row(modeOf(me))?.travel.spreads;
// For the weather alone (runtime/mode-weather.js), until it asks for the row: how often it snows, or false.
export const MODES = /* @__PURE__ */ (() => Object.fromEntries(Object.entries(ROWS).map(([mode, { may, clocks }]) => [mode, { snow: may.snow && clocks.snow }])))();

const rank = { small: 1, medium: 2, big: 3 };
export const louder = (a, b) => (rank[a] ?? 0) > (rank[b] ?? 0);
export const modeWait = () => row(screenMode.mode).much.wait;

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
    const span = row(modeOf(me)).clocks.naps.wake;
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
    const its = row(modeOf(me));
    if (its && me.napLater && clockNow() < me.napLater) return Infinity;
    return !its ? ordinary : its.may.naps ? Math.max(ordinary, its.clocks.naps.tired * 60000) : Infinity;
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
  const much = row(modeOf(me))?.much;
  if (!much?.many) return much;
  const n = screenMode.cast.reduce((sum, o) => sum + !o.atHome, 0);
  return n > 4 ? { ...much, rest: much.rest * n / 4, own: much.own * 4 / n } : much;
}

// Only exceptions to the big default. An ability supplies its own size.
const sizes = {
  shuffle: 'small', near: 'small', wander: 'small', chair: 'small', think: 'small', watch: 'small', lateReply: 'small', shower: 'small',
  shareBed: 'medium', giveBed: 'medium', dream: 'medium', wake: 'medium', startle: 'medium', cheer: 'medium', 'basketball.throw': 'medium',
};
const snow = {
  snowball: 'medium', snowFight: 'big', snowman: 'big', up: 'medium', offer: 'medium',
  stack: 'medium', tease: 'medium', throw: 'medium', flake: 'small', firstFlakes: 'small',
};
const switches = { bug: 'pests', glitch: 'pests', help: 'fight.duel', hunt: 'fight.evil', shareBed: 'bed', giveBed: 'bed' };
// The switch over an action, by its id in the catalog.
export const switchOf = ({ id, snow: play }) => play || snow[id] ? 'weather' : switches[id] ?? id;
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
  const value = snow[id] ?? WAYS[id] ?? sizes[id] ?? (what.snow ? ability(id)?.snowSize : drawn ?? ability(id)?.size);
  if (!Array.isArray(value)) return value ?? 'big';
  return count > 1 ? value[1] : value[0] ?? value[1];
}

export function pointerAllowed(mode, size) {
  const { may } = row(mode);
  if (mode === 'ambient' && screenMode.events?.pointerCalm === 'on') return !louder(size, 'medium');
  return may.pointer && !louder(size, may.largest);
}

export function pointerRecord(record) {
  for (let r = record; r; r = r.outer) if (r.id === 'pointer' && !r.asked) return r;
}

// Roll at the draw or when a small move asks to grow. Meetings use the friends' clock.
export function losesRoll(decision, paired = false) {
  if (decision.size !== 'medium' || decision.asked || paired || decision.members.length !== 1) return false;
  const [me] = decision.members;
  const share = row(modeOf(me))?.much.medium ?? 1;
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
  const { may } = row(mode);
  return !size || (id === 'pointer' ? !pointerAllowed(mode, size) : louder(size, may.largest)) ||
    ['fight.evil', 'hunt', 'flee'].includes(id) && !may.evil;
}

export function modeRefusal(me, what, others, outer, doing, last) {
  const { id } = what;
  const mode = groupMode(me, what, others, outer);
  if (!mode) return 'still';
  const key = switchOf(what);
  if (offFor(me, key) || others.some(o => key === 'weather' && offFor(o, key) || id === 'fight.duel' && offFor(o, id))) return 'one';
  if (forEveryone(key) === false) return 'all';
  const { much, travel } = row(mode), alone = what.kind === 'crossing' ? travel.alone : much.alone;
  const size = sizeWith(me, what, others, outer);
  if (outside(mode, id, size)) return 'mode';
  if (id === 'pointer' && screenMode.cast.some(o => o !== me &&
      [mode, modeOf(o), screenMode.mode].some(one => row(one).much.pointers === 1) &&
      pointerRecord(doing(o)))) return 'turn';
  const owner = outer?.turn?.owner;
  if (size === 'big' && screenMode.events?.waiting && !owner?.event && !events.has(id)) return 'turn';
  if (!takesTurn(what) && !owner) return null;
  if (much.again && !what.raise && outer?.id !== id && clockNow() - last.get(me)?.get(id) < much.again * 60000) return 'mode';
  if (alone && !louder(alone, size)) {
    for (const o of screenMode.cast) {
      const other = doing(o)?.turn?.owner;
      if (other && other !== owner && !louder(alone, other.size)) return 'turn';
    }
  }
  return null;
}
