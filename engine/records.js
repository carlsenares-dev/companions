// A run can live through many actions. Derived tokens use the same companion and generation.
import { clockNow } from './clock.js';

// Cleanup is safe until the replacement has actually begun settling.
const settled = new WeakMap();
export function settling(g) { settled.set(g.me, g.n); }
export const cleans = g => !(settled.get(g.me) > (g.began ?? g.n));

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

// Effects without runs ask here too, at the moment they become visible.
export function why(me, what) { return true; }

function finish(r) {
  if (r.over) return;
  r.over = true;
  if (r.turn?.owner === r) r.turn.owner = null;
  for (const me of r.runs.keys()) {
    if (active.get(me) !== r) continue;
    let parent = r.outer;
    while (parent?.over) parent = parent.outer;
    if (parent) active.set(me, parent);
    else active.delete(me);
  }
  r.runs.clear();
}

export function cut(me) {
  let r = active.get(me);
  active.delete(me);
  for (; r; r = r.outer) {
    r.runs.delete(me);
    if (r.asker === me || !r.runs.size) finish(r);
  }
}

// Keep the same record through recruitment. Move its borrowed turn before the
// old generation (including any enclosing action) is cut.
export function handOn(members) {
  const me = members[0];
  const r = doing(me);
  if (!r || r.runs.size !== 1) return;
  if (r.turn) r.turn.owner = r;
  if (r.outer) active.set(me, r.outer);
  else active.delete(me);
  r.outer = null;
  for (const member of members) r.runs.set(member, (member.gen || 0) + 1);
  return r;
}

export function shown(me, request, name = request?.key) {
  const id = name?.startsWith('pests:') ? 'pests' : name;
  const turn = me.design.moves?.idle?.includes(id) || ['weather', 'babies', 'pests', 'party.host', 'fight.duel', 'fight.ultra', 'fight.evil', 'basketball.throw', 'basketball.catch'].includes(id);
  return { id, by: request?.me ?? me, asked: !!request, turn };
}

export function open(gs, what, continued) {
  const me = gs[0].me, outer = doing(me);
  const { id, by = outer?.by ?? me, asked = outer?.asked ?? false, turn } = typeof what === 'string' ? { id: what } : what;
  if (!why(me, what)) return;
  const r = continued ?? { id, by, asked, kind: what.kind, since: clockNow(), size: undefined, wake: what.wake, runs: new Map(), asker: me, outer, turn: outer?.turn, over: false };
  if (!r.turn && turn) r.turn = { owner: r };
  for (const g of gs) {
    r.runs.set(g.me, g.me.gen);
    active.set(g.me, r);
  }
  return r;
}

export function close(r, g) {
  if (r && r.runs.get(g.me) === g.me.gen && (g.began ?? g.n) === g.me.gen) finish(r);
}

// Observe settlement without interposing another promise between script and caller.
export function during(g, what, script) {
  if ((g.began ?? g.n) !== g.me.gen) return script(g);
  const r = open([g], what);
  if (!r) return;
  const end = () => close(r, g);
  try {
    const result = script(g);
    if (result?.then) result.then(end, end);
    else end();
    return result;
  } catch (e) { end(); throw e; }
}
