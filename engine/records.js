// A run can live through many actions. Derived tokens use the same companion and generation.
import { clockNow } from './clock.js';
import { Cancelled } from './core.js';
import { screenMode } from './modes.js';
import { louder, losesRoll, modeRefusal, sizeWith, takesTurn, naps } from './mode-rules.js';
import { number } from './record-settling.js';
export { bystander, canMakeRoom } from './bystander.js';
export { cleans, settling } from './record-settling.js';

const unpaced = new Set(['nap', 'bed', 'down', 'shuffle', 'near', 'far', 'travel', 'leave']);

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
  try { for (const { me } of gs) { naps.carry(me); begin(me, me.wakeRequest); } }
  finally { if (meeting) finish(meeting); }
}

// A replacement starts afresh (outer = null). An action inside a script
// inherits the request, even on a friend's token.
const always = new Set([
  'look', 'lounge', 'sunglasses', 'hang', 'letGo', 'aside', 'makeRoom', 'keepAway',
  'pause', 'settle', 'stop', 'fall', 'follow', 'moveOn', 'hide', 'ride', 'hit', 'shake',
  'return', 'intoSight', 'arrive', 'enter', 'click', 'greet', 'pickUp', 'drop', 'firstWords', 'scene',
]);
const last = new WeakMap(), nobody = [];
const asAction = what => typeof what === 'string' ? { id: what } : what;

function limits(me, what, others, outer) {
  const { id } = what;
  if (!screenMode.mode || unpaced.has(id) && !what.raise) return null;
  return modeRefusal(me, what, others, outer, doing, last);
}

export function refusal(me, what, others = nobody, outer = doing(me)) {
  what = asAction(what);
  if ((what.asked ?? outer?.asked) || always.has(what.id)) return null;
  return limits(me, what, others, outer);
}
export const why = (me, what, others, outer) => !refusal(me, what, others, outer);

export function admit(me, what, others = nobody, outer = doing(me)) {
  if (what.members) {
    const { owner } = what;
    if (owner?.event && (owner.event.over || owner.over)) return null;
    if (!what.asked && what.revision !== screenMode.events?.revision)
      return admit(me, { ...what.what, by: what.by }, what.members.slice(1), owner ?? outer);
    return what;
  }
  what = asAction(what);
  const by = what.by ?? outer?.by ?? me, asked = what.asked ?? outer?.asked ?? false;
  if (!why(me, { ...what, by, asked }, others, outer)) return null;
  const members = [me, ...others];
  const paced = screenMode.mode && !always.has(what.id) && !unpaced.has(what.id);
  const size = paced ? sizeWith(me, what, others, outer) : what.size;
  return { what, by, asked, size, members, revision: screenMode.events?.revision, turn: paced ? takesTurn(what) : what.turn, owner: outer?.turn?.owner };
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
  const solo = !others.length && r.runs.size === 1 && !(r.turn?.owner?.runs.size > 1);
  const roll = solo && r.size === 'small' && size === 'medium';
  const allowed = !!yes && (!roll || (r.mediumAllowed ??= !losesRoll(yes)));
  if (!allowed) return false;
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
  if (r.turn?.owner === r) {
    r.event?.releaseTurn(r);
    r.turn.owner = null;
  }
  for (const me of r.runs.keys()) {
    const current = active.get(me);
    if (current !== r) {
      // Another player can still be walking when the asker leaves.
      // Its remaining steps no longer borrow the meeting's turn.
      if (r.turn && !r.turn.owner) {
        for (let child = current; child && child !== r; child = child.outer)
          if (child.turn === r.turn) child.turn = undefined;
      }
      continue;
    }
    let parent = r.outer;
    while (parent?.over) parent = parent.outer;
    active.set(me, parent);
    // The asker can leave while a partner is still getting up. Its token
    // remains busy until the group finally calls goOn for that partner.
    if ((cutShort || r.outer?.over) && !parent && me.idle === false) open([{ me, n: me.gen }], admit(me, 'stop'));
  }
  r.runs.clear();
}

export function cut(me) {
  naps.cut(me);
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
    id: what.id, revision: decision.revision, kind: what.kind, wake: what.wake, by, asked, since: clockNow(), size,
    runs: new Map(), asker: me, outer, turn: outer?.turn, over: false,
  };
  if (screenMode.mode && decision.owner?.event) r.turn = decision.owner.turn;
  if (!r.turn && decision.turn) r.turn = { owner: r };
  if (screenMode.mode) {
    if (!continued) screenMode.events?.opened(r, gs, decision);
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

// As with a cancelled tick, only awaiting the move ends the caller.
// A synchronous move can also be started without awaiting it.
function cancelledMove() {
  const stopped = Promise.reject(new Cancelled());
  stopped.catch(() => {});
  return stopped;
}

// Observe settlement without interposing another promise between script and caller.
export function during(g, what, script, others) {
  if (screenMode.mode && g.n !== g.me.gen) return cancelledMove();
  const decision = admit(g.me, what, others);
  if (!decision) return;
  const r = open([g], decision);
  if (!r) return screenMode.mode ? cancelledMove() : script(g);
  const end = () => close(r, g);
  try {
    const result = script(g);
    if (result?.then) result.then(end, end);
    else end();
    return result;
  } catch (e) { end(); throw e; }
}
