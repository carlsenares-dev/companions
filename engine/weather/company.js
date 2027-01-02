// Companions keep a snowman company, one of the person's own (stacks.js) mostly, now and then one of theirs: somebody greets it, hugs it, sits down beside it or dances with it (moments.js has what they do there).
//
//   when     one clock for the whole page, so that more companions don't make more of it. When it is time there is a turn, for one snowman and the one who can come to it; whoever that is hears of it while it rests (notice), and when
//            nobody can, the turn passes
//   whom     only one that stands there whole, awake, with a face that can be seen, and has nothing else going on: a gift that is brought, and one being built beside it, come first
//   where    on the edge that one is on already, and never so that it is before what the person's hand needs at theirs (handroom.js)
//   the end  it goes on only for as long as all of that holds, asked in each frame, and one place cleans up after it, however it ends (`left`, answers). Whoever is in the way of the person's hand goes aside at once
//
// What it does there is the companion's; who keeps whom company, and when the next one is, is the page's and goes with its snow (clear). The numbers are `company` in snow.js.
import { env, chance, hash, isCurrent, lerp, weighted, Cancelled } from '../core.js';
import { applyRest, baseOf, bodyAt, idleIsHeld, marginOn, onScreen, standHere } from '../companion.js';
import { activity, keepsStill } from '../activity.js';
import { can } from '../catalog.js';
import { clockNow } from '../clock.js';
import { coveredAt } from '../cover.js';
import { hooks } from '../hooks.js';
import { pressBegan, sincePress, working } from '../pointer.js';
import { stopHere, travelTo } from '../travel.js';
import { closestIn, freeBeside } from '../apart.js';
import { asLongAs } from '../abilities/footing.js';
import { heapOn } from './field.js';
import { createMoments } from './moments.js';
import { uprightOn } from './moves.js';
import { createNextTo } from './nextto.js';

// `men`, `building`, `hits`: those of the page. cast(): everybody on it. leaves(man, boxes): whether these leave the person's hand what it needs there. resting(), idle(): for how long the person hasn't worked, or done anything. holds(): they have a ball in the hand.
// waits(): a play that somebody chose is on, or waits for its snow. busy(me): that one has something else to do in the snow. dances(), less(): moments.js.
export function createCompany({ kind, men, building, hits, cast, leaves = () => true, resting = () => Infinity, idle = () => 0, holds = () => false, waits = () => false, busy = () => false, dances, less }) {
  const own = kind.company, { pointerFrom, placeFor } = createNextTo({ men, besideOf: building.besideOf });
  const moments = createMoments({ kind, men, does: building.does, placeFor, dances, less, leaves });
  let field = null, last = null;                         // the snow, and the clock of the last step
  // (By the time it is, and not by chance: a page with nobody to keep company goes on exactly as it would without this.)
  const pause = () => lerp(...own.every, hash(Math.round(clockNow()), 0, 29));
  let waited = 0, due = pause();                         // how long ago the last one began, and after how long the next one may
  let turn = null, on = null, before = null;             // whose turn it is: { what, man, me, since }; who is at it: { me, man, what, answers }; and what the last one was
  const seen = Object.fromEntries(Object.keys(moments).map(what => [what, 0]));      // (to look at)

  // ---------- whom ----------
  // It stands there whole and awake, and hasn't begun to melt.
  const isWhole = man => men.has(man) && man.shown && !man.site && !man.stage && !man.headless && man.clears === null && man.sinks === null && man.heap.goneAt == null && men.heapStays(man)
    && (man.own ? man.woke !== null && man.leaves === null && man.stack.length > 1 && man.stack[0].waited >= kind.stack.wakes.lasts : man.has.has('face'));
  function hasFace(man) {
    const { x, y } = men.middleOf(man, man.balls.length - 1);
    return x >= 0 && x <= env.W && y >= 0 && !coveredAt(man, x, y);
  }
  const isOpen = man => isWhole(man) && !man.company && !man.gift && !man.wobble && hasFace(man) && !men.all.some(one => one.site && one.beside === man);
  const stoodFor = man => (man.own ? man.stack[0].waited : last - man.born);
  // How likely it is to get a turn: several share it, and what they are together less likely than sure, the turn passes.
  const likely = man => (man.own ? 1 : 1 / own.own) * (stoodFor(man) >= own.long ? own.later : 1);

  // ---------- who ----------
  const isOn = (me, { heap }) => !!me.anchor && heapOn(field, baseOf(me.anchor)) === heap;
  const mayCome = me => can(me, 'weather') && !me.evil && !keepsStill(me);
  const canCome = (me, man) => isOn(me, man) && uprightOn(me) && !me.moving && mayCome(me) && (hooks.joins?.(me, null) ?? true) && !busy(me) && !hits.inBall(me) && hits.open(me) === 'yes';
  // The person's hand is at work: whatever it does, in here or in another window, and with the snow, too.
  const works = () => working() || resting() < own.free || sincePress() < own.free;
  const isNear = (man, lo, hi) => pointerFrom(man, lo, hi) < own.keeps * env.S;
  // Where that one would do that with it, or null. (Not where the pointer is just now, nor anywhere near it while they work.)
  function placeOf(what, me, man) {
    const place = moments[what].place(me, man);
    return place && pointerFrom(man, place.lo, place.hi) >= (works() ? own.keeps : own.clear) * env.S && (!man.own || leaves(man, place.boxes)) ? place : null;
  }

  // ---------- when ----------
  const isFree = () => !waits() && !holds();
  // It is time for one: a snowman by chance, and where nobody can come to that one just now (another one stands in the way), the next.
  function chooses(since) {
    if (idle() >= kind.noticing.there || !isFree()) return null;
    const all = men.all.filter(isOpen);
    if (!all.length || !chance(all.reduce((sum, man) => sum + likely(man), 0))) return null;
    while (all.length) {
      const man = weighted(all, likely), its = choosesAt(man, since);
      if (its) return its;
      all.splice(all.indexOf(man), 1);
    }
    return null;
  }
  // What comes first there by chance (the last one last) and has somebody who can come for it, the nearest one; or null.
  function choosesAt(man, since) {
    const who = cast().filter(me => canCome(me, man)).sort((a, b) => Math.abs(a.x - man.x) - Math.abs(b.x - man.x));
    const left = who.length ? Object.keys(moments).filter(what => own[what].often > 0) : [];
    while (left.length) {
      const what = weighted(left, one => (one === before ? own[one].often / 100 : own[one].often)), me = who.find(one => placeOf(what, one, man));
      if (me) return { what, man, me, since };
      left.splice(left.indexOf(what), 1);
    }
    return null;
  }
  // (In every frame, also where nothing stands: nothing is made for it then.)
  // A missed opportunity keeps its usual wait. Refusal leaves the
  // clock due and the same invitation available for another try.
  let pending = null;
  function endTurn() {
    if (pending && !pending.refused) { waited = pending.elapsed; due = pending.next; }
    pending = turn = null;
  }
  function step(at, snow, still, gap) {
    const ms = last === null || still || gap ? 0 : Math.max(0, at - last);
    field = snow; last = at; if (ms) waited += ms;
    if (pending) pending.elapsed += ms;
    if (turn && (still || gap || at - turn.since > own.waits)) endTurn();
    if (still || gap || on || turn || waited < due * activity().together) return;
    const next = pause();
    turn = chooses(at);
    if (turn) pending = { next, elapsed: 0 };
    else { waited = 0; due = next; }
  }

  // Asked by one that rests: its script, or null.
  function notice(me, began, plays, accept = () => true) {
    if (turn?.me !== me) return null;
    if (!isFree() || idleIsHeld() || !isOpen(turn.man) || !canCome(me, turn.man)) { endTurn(); return null; }
    pending.refused = !accept();
    if (pending.refused) return null;
    const its = turn;
    return g => keeps(g, its);
  }

  // ---------- one of them ----------
  async function keeps(g, its) {
    const { me } = g, { what, man } = its;
    if (turn !== its) return;
    endTurn();
    standHere(me);
    const place = isOpen(man) && me.anchor ? placeOf(what, me, man) : null;
    if (!place) return;
    const { ledge, dir } = place, run = me.gen, { turns } = man, pressed = pressBegan(), left = [], answers = men.answers(man), mine = { me, man, what, answers }, half = me.shapes.normal.bw / 2 * me.s;
    const near = () => isNear(man, Math.min(me.x, man.x) - half, Math.max(me.x, man.x) + half);
    let hand = false;                                    // it was the person's hand that ended it
    let hit = false;
    function finish() {
      for (const ends of left) ends();
      answers.ends();
      if (on === mine) on = null;
      if (me.gen === run) { me.dancing = false; if (!me.moving) stands(me); }
    }
    mine.hit = () => { hit = true; finish(); };
    const goes = () => {
      if (on !== mine) return false;
      if (holds() || ((pressBegan() !== pressed || works()) && near())) { hand = true; return false; }
      return !waits() && isWhole(man) && man.turns === turns && mayCome(me) && (me.moving || isOn(me, man));
    };
    on = mine; waited = 0; before = what; seen[what]++;
    try {
      await moments[what].plays({ part: { me, g: asLongAs([g], goes)[0], dir }, man, answers, place, left });
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
    } finally {
      if (!hit) finish();
    }
    if (me.moving) await stopHere(g, [ledge]);
    if (!hit && (hand || inTheWay(me, man))) await aside(g, man, ledge);
  }
  // It stands there as anybody does, whatever it was in the middle of.
  function stands(me) {
    Object.assign(me, { jump: 0, bob: 0, nextMorph: 0 });
    if (me.anchor) applyRest(me, me.anchor = { ...me.anchor, rest: 'stand' });
  }
  const inTheWay = (me, man) => man.own && men.has(man) && !!me.anchor && !leaves(man, [bodyAt(me, me.x, me.y, me.s)]);
  // Away from it, quickly, on the side where it stands.
  async function aside(g, man, ledge) {
    const { me } = g, edge = ledge.geom(), { l, r } = men.boxOf(man), body = bodyAt(me, 0, me.y, me.s), side = Math.sign(me.x - man.x) || 1;
    if (!edge || !me.anchor) return;
    const margin = marginOn(me, edge, me.s), [a, b] = onScreen(me, me.s, edge.x1 + margin, edge.x2 - margin), free = freeBeside(me);
    const [from, to] = side > 0 ? [Math.max(a, r + own.aside * env.S - body.l), b] : [a, Math.min(b, l - own.aside * env.S - body.r)];
    const x = closestIn(free(from, to, me.y, me.s, body), me.x);
    if (x === null) return;
    if (Math.abs(x - me.x) < 1) return;
    me.hurry = true;
    try { await travelTo({ ledge, dx: x - edge.x1, rest: 'stand' }, g, 'walk'); } finally { me.hurry = false; }
  }

  return {
    step, notice,
    // Whether it is at it, or about to be; and whether it is in the middle of it.
    has: me => on?.me === me || turn?.me === me, isAt: me => on?.me === me,
    hit(me) { if (on?.me !== me) return false; on.hit(); return true; },
    // The weather was switched off: that is the end of it, at once.
    stops() { on?.answers.ends(); on = null; endTurn(); },
    clear() { this.stops(); field = last = null; waited = 0; due = pause(); },
    seen: () => ({ ...seen, on: on && { me: on.me, man: on.man, what: on.what }, turn }),
  };
}
