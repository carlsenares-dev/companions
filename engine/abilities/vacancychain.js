// A vacancy (Lodger): when one hermit crab moves house, the next in line moves into the one it left.
// With a friend about, that's the friend. It moves out into something new, and the friend, who has
// been wondering about that shell for a while, tries on the old one, and wears it a little way up and
// down, wobbling. Very nice. But it's not really for everybody: back it goes, and a heart for the offer.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. Alone
// it just looks its home over. chain() is the whole thing, with both run tokens (its own first), for
// the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { cast, pulse, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { beside, free, sameSurface } from './company.js';
import { seat } from './hitchhike.js';
import { homeOf, moveInto, shutPx, homeProp, dropIn, vanish, roomOf } from './homes.js';
import { moveOut, moveIn, nextHome, knock } from './househunt.js';

const AGAIN = 5 * 60000;         // at most once in this long (ms), at normal activity
const DEEP = 2;                  // how far down it comes on a head, its pixels

export async function chain([g, gO]) {
  const me = g.me, o = gO.me, s = me.s;
  standHere(me); standHere(o);
  if (!me.anchor || !o.anchor) return;
  const side = Math.sign(o.x - me.x) || 1;
  await travelTo(beside(me, side), gO);
  if (!sameSurface(me, o)) return;
  const at = Math.sign(o.x - me.x) || 1, room = roomOf(me);
  if (!room) return;
  o.pose.eyes = at > 0 ? 'left' : 'right';
  let left = null, find = null, worn = null, on = false;
  const old = homeOf(me), q = room.base.geom();
  // Somewhere it can move on to, on the side away from its friend.
  const x1 = clamp(me.x - at * 21 * s, room.lo, room.hi);
  try {
    find = homeProp(me, nextHome(me), clamp(x1 - at * 4 * s, room.lo, room.hi), me.y);
    await dropIn(g, find);
    me.pose.eyes = at > 0 ? 'left' : 'right';
    await wait(300, g);
    left = await moveOut(g, clamp(find.x + at * 12.5 * s, room.lo, room.hi));
    await knock(g, -at);
    await moveIn(g, find);
    find = null;
    me.pose.eyes = at > 0 ? 'right' : 'left';
    await wait(250, g);
    // The friend has a look at the old one, and on it goes.
    if (!sameSurface(me, o)) return;
    await travelTo({ ledge: room.base, dx: clamp(left.x + at * (o.shapes.normal.bw / 2 + 7) * s, q.x1, q.x2) - q.x1, rest: 'stand' }, gO, 'walk');
    o.pose.eyes = at > 0 ? 'left' : 'right';
    await wait(450, gO);
    props.delete(left);
    worn = homeProp(me, old, left.x, left.y, { front: true, px: shutPx(me, old) });
    left = null;
    const top = () => { const h = seat(o); return { x: h.x, y: h.y + (o.design.body.kind === 'art' ? DEEP : 1) * s }; };
    const x0 = worn.x, y0 = worn.y;
    await animate(520, gO, t => { const h = top(), k = easeInOut(t); worn.x = lerp(x0, h.x, k); worn.y = lerp(y0, h.y, k) - 13 * s * 4 * t * (1 - t); worn.rot = at * Math.PI * 2 * k; });
    on = true;
    pulse(o, 'squash');
    // Up and down in it, wobbling.
    let done = false;
    const wearing = (async () => { while (!done) { await tick(g); const h = top(); worn.x = h.x; worn.y = h.y; worn.rot = 0.09 * Math.sin(clockNow() / 130) * (o.moving ? 1 : 0.2); } })();
    wearing.catch(() => {});
    try {
      await wait(500, gO);
      const back = o.x, away = clamp(o.x + at * 13 * s, q.x1 + 9 * s, q.x2 - 9 * s);
      for (const x of [away, back]) {
        if (!room.base.geom() || !o.anchor) return;
        await travelTo({ ledge: room.base, dx: x - q.x1, rest: 'stand' }, gO, 'walk');
      }
      turnTo(o, -at);
      fx.heart((me.x + o.x) / 2, Math.min(me.y, o.y) - 17 * s, s);
      await Promise.all([happyHop(g, 1), wait(700, gO)]);
    } finally { done = true; }
    // No, it's yours.
    const x2 = worn.x, y2 = worn.y, to = (me.x + o.x) / 2;
    await animate(420, gO, t => { worn.x = lerp(x2, to, t); worn.y = lerp(y2, me.y, t) - 9 * s * 4 * t * (1 - t); worn.rot = -at * Math.PI * 2 * t; });
    worn.rot = 0;
    setShape(o, 'normal', 'front');
    await wait(450, g);
    vanish(me, worn); worn = null;
    me.movedAt = clockNow();
    await wait(350, g);
  } finally {
    for (const x of [left, find, worn]) if (x) props.delete(x);
    if (me.pose.form === 'bare') moveInto(me, old);
    if (on) { o.pose.eyes = 'center'; if (o.anchor && !o.moving) setShape(o, 'normal', 'front'); }
    Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
    me.rot = 0;
  }
}

export default {
  label: 'Gives house',
  size: ['small', 'medium'],
  partners: ['ferris', 'snail', 'clawd'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.chainedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (friend && baseOf(me.anchor).geom() && hooks.playWith?.(me, [friend], chain)) { me.chainedAt = clockNow(); return; }   // together from here
    // Nobody about: it looks its home up and down, and gives it a pat.
    me.pose.eyes = 'up';
    await wait(700, g);
    me.pose.armR = 'up';
    await wait(200, g);
    pulse(me, 'squash');
    await wait(250, g);
    Object.assign(me.pose, { armR: 'side', eyes: 'center' });
  },
};
