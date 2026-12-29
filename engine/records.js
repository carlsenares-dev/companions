// A run can live through many actions. Derived tokens use the same companion and generation.
import { clockNow } from './clock.js';
import { ability } from './abilities.js';
import { keepsStill } from './activity.js';
import { forEveryone, offFor } from './catalog.js';
import { events, louder, MODES, modeOf, screenMode, sizeOf, strictest, switchOf, unpaced } from './modes.js';

// Cleanup is safe until the replacement has actually begun settling.
const settled = new WeakMap();
export function settling(g) { settled.set(g.me, g.n); }
const number = g => g.began ?? g.n;
export const cleans = g => !(settled.get(g.me) > number(g));

const active = new WeakMap(), makers = new WeakMap();
export function puppetOf(me, g) { makers.set(me, g); }
export function doing(me) {
  const maker = makers.get(me);
  if (maker) return maker.me.gen === maker.n ? doing(maker.me) : null;
  const r = active.get(me);
  return r && r.runs.get(me) === me.gen ? r : null;
}

// Both new naps are in place before the meeting gives up its turn.
// The wake requests live on the sleepers, never on the shared prop.
export function apart(gs, begin) {
  const meeting = doing(gs[0].me);
  if (meeting) for (const { me } of gs) active.delete(me);
  try { for (const { me } of gs) begin(me, me.wakeRequest); }
  finally { if (meeting) finish(meeting); }
}

// A replacement starts afresh (outer = null). An action inside a script
// inherits the request, even on a friend's token.
const always = new Set([
  'look', 'lounge', 'sunglasses', 'think', 'hang', 'letGo', 'aside', 'makeRoom', 'keepAway',
  'pause', 'settle', 'stop', 'fall', 'follow', 'moveOn', 'hide', 'ride', 'hit', 'shake',
  'return', 'intoSight', 'arrive', 'enter', 'click', 'pickUp', 'drop', 'firstWords', 'scene',
]);
const last = new WeakMap(), nobody = [];
const asAction = what => typeof what === 'string' ? { id: what } : what;
const takesTurn = what => what.turn ?? (!!ability(what.id)?.idle || ['bug', 'glitch', 'babies', 'shareBed', 'giveBed', 'dream', 'party.host', 'basketball.throw', 'fight.duel', 'fight.evil', 'hunt'].includes(what.id));

// A script can ask for more room before it finds its partner. Adding
// the partner must still fit the part that was already approved.
function sizeWith(me, what, others, outer) {
  const joining = others.length && outer?.id === what.id;
  const count = joining ? new Set([...outer.runs.keys(), ...others]).size : 1 + others.length;
  const size = sizeOf(me, what, count);
  return joining && size && louder(outer.size, size) ? outer.size : size;
}

function limits(me, what, others, outer) {
  const { id } = what;
  if (!screenMode.mode || unpaced.has(id) && !what.raise) return null;
  const by = what.by ?? outer?.by, owner = outer?.turn?.owner;
  // A probe needs no copy of the group. Repeated members change neither
  // the Still check nor the strictest mode.
  if (keepsStill(me) || keepsStill(by) || others.some(keepsStill)) return 'still';
  let mode = strictest(others, events.has(id), modeOf(me));
  if (by && by !== me) mode = strictest([by], false, mode);
  for (let r = outer; r; r = r !== owner ? owner : null) {
    for (const member of r.runs.keys()) if (keepsStill(member)) return 'still';
    mode = strictest(r.runs.keys(), false, mode);
  }
  const key = switchOf(what);
  if (offFor(me, key) || others.some(o => key === 'weather' && offFor(o, key) || id === 'fight.duel' && offFor(o, id))) return 'one';
  if (forEveryone(key) === false) return 'all';
  const row = MODES[mode];
  const size = sizeWith(me, what, others, outer);
  if (!size || louder(size, row.largest) || id === 'pointer' && !row.pointer ||
      ['fight.evil', 'hunt', 'flee'].includes(id) && !row.evil) return 'mode';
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

export function refusal(me, what, others = nobody, outer = doing(me)) {
  what = asAction(what);
  if ((what.asked ?? outer?.asked) || always.has(what.id)) return null;
  return limits(me, what, others, outer);
}
export const why = (me, what, others, outer) => !refusal(me, what, others, outer);

export function admit(me, what, others = nobody, outer = doing(me)) {
  if (what.members) return what;        // already decided, before the first change
  what = asAction(what);
  const by = what.by ?? outer?.by ?? me, asked = what.asked ?? outer?.asked ?? false;
  if (!why(me, { ...what, by, asked }, others, outer)) return null;
  const members = [me, ...others];
  const paced = screenMode.mode && !always.has(what.id) && !unpaced.has(what.id);
  const size = paced ? sizeWith(me, what, others, outer) : what.size;
  return { what, by, asked, size, members, turn: paced ? takesTurn(what) : what.turn, owner: outer?.turn?.owner };
}

function raise(owner, size) {
  if (owner && louder(size, owner.size)) owner.size = size;
}

// A louder part of this same script. A probe elsewhere never raises a turn.
export function may(g, size, others = []) {
  if (!screenMode.mode) return true;
  const r = doing(g.me);
  if (g.n !== g.me.gen || !r) return false;
  const yes = admit(g.me, { id: r.id, size, raise: true, snow: r.snow, turn: !!r.turn }, others, r);
  if (!yes) return false;
  raise(r, yes.size);
  raise(yes.owner, yes.size);
  return true;
}

// An effect with no run commits here. Looking for a candidate never does.
export function effect(me, what, others) {
  const decision = admit(me, what, others, doing(what.by ?? me));
  if (!decision) return false;
  raise(decision.owner, decision.size);
  return true;
}

function finish(r, cutShort = false) {
  if (r.over) return;
  r.over = true;
  if (r.turn?.owner === r) r.turn.owner = null;
  for (const me of r.runs.keys()) {
    if (active.get(me) !== r) continue;
    let parent = r.outer;
    while (parent?.over) parent = parent.outer;
    active.set(me, parent);
    // The asker can leave while a partner is still getting up. Its token
    // remains busy until the group finally calls goOn for that partner.
    if (cutShort && !parent && me.idle === false) open([{ me, n: me.gen }], admit(me, 'stop'));
  }
  r.runs.clear();
}

export function cut(me) {
  let r = active.get(me);
  active.delete(me);
  for (; r; r = r.outer) {
    r.runs.delete(me);
    if (r.asker === me || !r.runs.size) finish(r, true);
  }
}

// Keep the same record through recruitment. Move its borrowed turn before the
// old generation (including any enclosing action) is cut.
export function handOn(members, decision) {
  const me = members[0];
  const r = doing(me);
  if (!r || r.runs.size !== 1) return;
  raise(r, r.turn?.owner?.size);
  raise(r, decision?.size);
  if (r.turn) r.turn.owner = r;
  active.set(me, r.outer);
  r.outer = null;
  for (const member of members) r.runs.set(member, (member.gen || 0) + 1);
  return r;
}

export function open(gs, decision, continued) {
  const me = gs[0].me, outer = doing(me);
  if (number(gs[0]) !== me.gen) return;
  const { what, by, asked, size } = decision;
  const r = continued ?? {
    id: what.id, kind: what.kind, wake: what.wake, by, asked, since: clockNow(), size,
    runs: new Map(), asker: me, outer, turn: outer?.turn, over: false,
  };
  if (!r.turn && decision.turn) r.turn = { owner: r };
  if (screenMode.mode) {
    r.snow = what.snow;
    raise(r, size);
    raise(r.turn?.owner, size);
    if (decision.turn && !continued && me) {
      if (!last.has(me)) last.set(me, new Map());
      last.get(me).set(what.id, r.since);
    }
  }
  for (const g of gs) {
    r.runs.set(g.me, g.me.gen);
    active.set(g.me, r);
  }
  return r;
}

export function close(r, g) {
  if (r && r.runs.get(g.me) === number(g) && g.me.gen === number(g)) finish(r);
}

// Observe settlement without interposing another promise between script and caller.
export function during(g, what, script, others) {
  const decision = admit(g.me, what, others);
  if (!decision) return;
  const r = open([g], decision);
  if (!r) return script(g);
  const end = () => close(r, g);
  try {
    const result = script(g);
    if (result?.then) result.then(end, end);
    else end();
    return result;
  } catch (e) { end(); throw e; }
}
