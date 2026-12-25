// Whoever stands about in the snow brings a snowman of the person's own (stacks.js) something, once: a while after that has come to life one of them gets a hat or a scarf in its own color out of the
// snow, puts that on it, and is proud of it. The movements are those of whoever builds one (building.js).
//
//   gets     what somebody gives it: { what: one of GIFTS, color, at: from when on (null: it has had it) }, or null before it has ever come to life
//   gift     while somebody is at it: { me, things } (snowman.js draws what that one has in a hand)
//
// Nobody does while the person works, or near the pointer; one who has begun stops then, what it had in its hand falls down, and somebody comes again later. The numbers are `stack.gift` in snow.js.
import { env, pick, rand } from '../core.js';
import { baseOf, cast, marginOn, onScreen, takesPlace } from '../companion.js';
import { can } from '../catalog.js';
import { hooks } from '../hooks.js';
import { pointerAt } from '../pointer.js';
import * as world from '../world.js';
import { heapOn } from './field.js';
import { colorsFor } from './building.js';
import { around } from './manlook.js';
import { standsInIt } from './moves.js';

export const GIFTS = ['top', 'bobble', 'scarf'];

// mine(): all of them. alive(man): it has its face. squaresOf(man, part): what such a thing is made of, where it belongs on it. resting(): for how long the person hasn't done anything.
export function createGifts({ kind, men, mine, alive, squaresOf, building, resting }) {
  const own = kind.stack.gift, partOf = ({ gets: { what } }) => (what === 'scarf' ? 'scarf' : 'hat');
  let field = null, now = 0;

  // It has just come to life. (One that had something and lost it gets nothing more.)
  const wakes = man => { man.gets ??= { what: pick(GIFTS), color: null, at: 0 }; if (man.gets.at !== null) man.gets.at = now + rand(...own.after); };
  // How far the pointer is from a stretch of the edge, as high as that one is with whoever stands beside it.
  function pointerFrom({ heap, balls, s }, x1, x2) {
    const p = pointerAt();
    return p ? Math.hypot(Math.max(x1 - p.x, 0, p.x - x2), Math.max(heap.y + balls.at(-1).top * s - p.y, 0, p.y - heap.y)) : Infinity;
  }
  const isFree = (man, x1, x2) => resting() >= own.free && pointerFrom(man, x1, x2) >= own.keeps * env.S;
  // Where that one stands for it, on the side where it is: { near, ends, dir }; or null: it can't get there, or it is too far.
  function placeFor(me, man) {
    const { heap, x } = man, ledge = baseOf(me.anchor), edge = ledge.geom(), dir = Math.sign(x - me.x) || 1, half = me.shapes.normal.bw / 2 * me.s, wins = world.windowList();
    if (!edge || Math.abs(x - me.x) > own.near * env.S) return null;
    const near = x - dir * building.besideOf(me, dir, man), margin = marginOn(me, edge, me.s), [a, b] = onScreen(me, me.s, edge.x1 + margin, edge.x2 - margin), steps = near - dir * own.back * me.s;
    if (near < a || near > b) return null;
    const ends = Math.min(b, Math.max(a, steps)), lo = Math.min(me.x, near, ends) - half, hi = Math.max(me.x, near, ends) + half;
    const taken = cast.some(o => o !== me && takesPlace(o) && Math.abs(o.y - heap.y) < own.high * env.S && o.x > lo - half && o.x < hi + half) || men.inTheWay(heap, lo, hi, man);
    return !taken && heap.pieces.some(({ x1, x2 }) => x1 <= lo + half && x2 >= hi - half) && [near, ends].every(at => world.visibleOn(ledge, at, heap.y, me.s, wins)) && isFree(man, Math.min(lo, x), Math.max(hi, x))
      ? { near, ends, dir, ledge } : null;
  }
  const isDue = man => alive(man) && man.shown && !man.stage && !man.gift && man.gets?.at !== null && now >= man.gets.at && man.heap.goneAt == null;

  // Asked by one that rests: its script, or null.
  function notice(me) {
    if (!field || !mine.some(isDue) || !can(me, 'weather') || me.evil || !standsInIt(me) || !(hooks.joins?.(me, null) ?? true)) return null;
    const heap = heapOn(field, baseOf(me.anchor)), man = mine.find(one => one.heap === heap && isDue(one) && placeFor(me, one));
    return man ? g => brings(g, man) : null;
  }
  async function brings(g, man) {
    const { me } = g, place = isDue(man) && placeFor(me, man);
    if (!place) return;
    const part = partOf(man), gift = { me, things: [] }, open = () => man.gift === gift && men.has(man) && alive(man) && man.shown;
    man.gift = gift; man.gets.color = colorsFor([me]).cap; man.watches = me; man.born = Infinity;
    const site = {
      man, ...men.inHand(man, gift, open),
      placeOf() { const { c, r } = around(squaresOf(man, part)); return { x: man.x + c * man.s, y: man.y + (r + 0.5) * man.s }; },
      wears() { if (!open()) return; gift.things = []; man.gets.at = null; man.has.add(part); if (part === 'hat') man.hop = { at: now, high: own.hops }; },
      specks: (x, y, n) => men.specks(x, y, env.S, n, undefined, 0.5),
      spot: i => men.middleOf(man, i),
      looks() {},
      hatAt: () => ({ x: man.x, y: man.y + man.balls.at(-1).top * man.s }),
    };
    const stays = () => open() && isFree(man, Math.min(me.x, man.x), Math.max(me.x, man.x));
    try {
      await building.brings(g, stays, { site, ...place, thing: part, squares: squaresOf(man, part) });
    } finally {
      if (man.gift === gift) { men.letsGo(man); man.gift = null; }
      if (man.watches === me) man.born = now;
      if (man.gets.at !== null) man.gets.at = now + rand(...own.after);
    }
  }
  return { step(at, snow) { now = at; field = snow; }, wakes, notice };
}
