// Whoever stands about in the snow brings a snowman of the person's own (stacks.js) something, once: a while after that has come to life one of them gets a hat or a scarf in its own color out of the
// snow, puts that on it, and is proud of it. The movements are those of whoever builds one (building.js).
//
//   gets     what somebody gives it: { what: one of GIFTS, color, at: from when on (null: it has had it) }, or null before it has ever come to life
//   gift     while somebody is at it: { me, things } (snowman.js draws what that one has in a hand)
//
// Nobody does while the person works, or near the pointer; one who has begun stops then, what it had in its hand falls down, and somebody comes again later. The numbers are `stack.gift` in snow.js.
import { env, pick, rand } from '../core.js';
import { baseOf } from '../companion.js';
import { can } from '../catalog.js';
import { hooks } from '../hooks.js';
import { heapOn } from './field.js';
import { colorsFor } from './building.js';
import { around } from './manlook.js';
import { standsInIt } from './moves.js';
import { createNextTo } from './nextto.js';

export const GIFTS = ['top', 'bobble', 'scarf'];

// mine(): all of them. alive(man): it has its face. squaresOf(man, part): what such a thing is made of, where it belongs on it. resting(): for how long the person hasn't done anything.
export function createGifts({ kind, men, mine, alive, squaresOf, building, resting }) {
  const own = kind.stack.gift, partOf = ({ gets: { what } }) => (what === 'scarf' ? 'scarf' : 'hat');
  const nextTo = createNextTo({ men, besideOf: building.besideOf });
  let field = null, now = 0;

  // It has just come to life. (One that had something and lost it gets nothing more.)
  const wakes = man => { man.gets ??= { what: pick(GIFTS), color: null, at: 0 }; if (man.gets.at !== null) man.gets.at = now + rand(...own.after); };
  const isFree = (man, x1, x2) => resting() >= own.free && nextTo.pointerFrom(man, x1, x2) >= own.keeps * env.S;
  // Where that one stands for it, as nextto.js has it, or null.
  function placeFor(me, man) { const place = nextTo.placeFor(me, man, own); return place && isFree(man, place.lo, place.hi) ? place : null; }
  const isDue = man => alive(man) && man.shown && !man.stage && !man.gift && !man.company && man.gets?.at !== null && now >= man.gets.at && man.heap.goneAt == null;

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
