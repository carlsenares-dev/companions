// A run can live through many actions. Derived tokens use the same companion and generation.
import { clockNow } from './clock.js';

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
function allowed(me, what, others) { return true; }
export function why(me, what, others = []) {
  return what.asked || always.has(what.id ?? what) || allowed(me, what, others);
}

export function admit(me, what, others = [], outer = doing(me)) {
  if (what.members) return what;        // already decided, before the first change
  if (typeof what === 'string') what = { id: what };
  const by = what.by ?? outer?.by ?? me, asked = what.asked ?? outer?.asked ?? false;
  if (!why(me, { ...what, by, asked }, others)) return null;
  return { what, by, asked, size: what.size, members: [me, ...others] };
}

// An effect with no run commits here. Looking for a candidate never does.
export function effect(me, what, others) {
  const decision = admit(me, what, others, doing(what.by ?? me));
  if (!decision) return false;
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
export function handOn(members) {
  const me = members[0];
  const r = doing(me);
  if (!r || r.runs.size !== 1) return;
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
  if (!r.turn && what.turn) r.turn = { owner: r };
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
