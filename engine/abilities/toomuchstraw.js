// The Scarecrow and the Tin Woodman. One is sure he has no heart, and weeps over every little thing, until he rusts. The other is sure he
// has no brain, and has the idea: he pulls the straw out of his own chest and dries those tears with it. Now there is hardly anything left
// in him. So the Tin Woodman stuffs him again, and out of sheer kindness a handful too many.
// With anybody else it's he who is losing his straw, and that one helps him. With nobody about he does it himself. It is always too much.

import { animate, clamp, clockNow, easeInOut, env, isCurrent, lerp, wait } from '../core.js';
import { pointOf, pulse, setShape, spotPoint, standHere } from '../companion.js';
import { props } from '../stage.js';
import { baseOf, travelTo } from '../travel.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { asLongAs } from './footing.js';
import { withFriend } from './monaparts.js';
import { designOf } from './weapons.js';
import { rust, tear, trickles } from './tinparts.js';
import { cheers, filled, handful, inOrder, puts, sheds, stack, strawOf } from './strawparts.js';

const CHEST = -5, SIDE = 7;                      // the middle of his chest, and where the heap of his straw lies beside him (his pixels)
const LOW = 0.15;                                // how much is left in him when he needs help
const ROUNDS = ['round', 'rounder'];             // what he looks like with more in him than there was

const toward = dir => (dir > 0 ? 'right' : 'left');
// How far apart the two stand for it at least, from middle to middle.
const apart = (me, friend) => friend.shape.bw / 2 * friend.s + 11 * me.s;
// The place beside that friend for it, or null where there isn't room for both, as on a narrow window.
function placeBeside(me, friend) {
  const spot = beside(friend, Math.sign(me.x - friend.x) || 1, me), at = spot && spotPoint(me, spot);
  return at && Math.abs(at.x - friend.x) >= apart(me, friend) ? spot : null;
}

// scene([his run, the friend's]), for the gallery too.
export async function stuffed([g0, guest0]) {
  const me = g0.me, p = me.pose;
  if (guest0) standHere(guest0.me);
  const spot = guest0 && placeBeside(me, guest0.me), friend = spot ? guest0.me : null, tin = friend?.design.id === 'tin-man';
  // (A square less is still room enough: who breathes or turns needn't let go.)
  const near = () => isCurrent(guest0) && sameSurface(me, friend) && Math.abs(me.x - friend.x) >= apart(me, friend) - me.s;
  let heap = null, hand = null;
  try {
    if (friend) {
      friend.pose.eyes = tin ? 'down' : toward(me.x - friend.x);
      if (tin) { rust(friend, 1); tear(friend, 0); }
      await travelTo(spot, g0, 'walk');
      if (!near()) return;
    }
    // (It's over for both of them when one is taken away, or when there is no room for the two any more.)
    const [g] = friend ? asLongAs([g0], near) : [g0];
    const s = me.s, way = friend ? Math.sign(friend.x - me.x) || 1 : me.x + 12 * s < Math.min(env.W, baseOf(me.anchor).geom()?.x2 ?? env.W) ? 1 : -1, arm = way > 0 ? 'armR' : 'armL';
    const chest = () => ({ x: me.x + way * 1.5 * s, y: me.y - me.jump + CHEST * s }), ground = () => ({ x: me.x + way * SIDE * s, y: me.y });
    const between = (a, b, k, high = 0) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - high * s * 4 * k * (1 - k) });
    setShape(me, 'normal', 'front');
    heap = stack(me, ground, { wide: 9, tall: 5, on: () => me.anchor && baseOf(me.anchor) });
    if (tin) await dries(); else await leaks();
    await wait(260, g);

    // ---------- the two ways it begins ----------
    // His idea: his own straw, on those cheeks.
    async function dries() {
      // (His near cheek, and the far one.)
      const eyes = designOf(friend).body.eyes.at, cheek = i => () => { const at = eyes[(way > 0) === (i === 0) ? 0 : 1]; return pointOf(friend, [at[0] + 1, at[1] + 2.5]); };
      p.eyes = toward(way);
      for (let i = 0; i < 4; i++) {
        tear(friend, i % 2);
        if (i === 1) rust(friend, 2);
        await wait(300, g);
      }
      // What could one do? He, of all people, knows.
      p.eyes = 'up';
      await wait(420, g);
      p.eyes = 'wide';
      pulse(me, 'stretch');
      fx.star(me.x - way * 7 * s, me.y - 19 * s, 480, { color: strawOf(me)[0] });
      await wait(320, g);
      p.eyes = 'down';
      let at = chest;
      hand = handful(me, () => at());
      p.armsFront = true;
      await animate(260, g, t => { p[arm] = lerp(1.57, -1.57, easeInOut(t)); });
      sheds(me, chest().x, chest().y, 4, 12);
      // Out of his chest, over to him, and dabbed on. And once more.
      let left = 1;
      for (let i = 0; i < 2; i++) {
        const to = cheek(i), from = left;
        at = chest;
        p.eyes = toward(way);
        let k = 0;
        at = () => between(chest(), to(), k, 2);
        await animate(340, g, t => { k = easeInOut(t); filled(me, lerp(from, from - 0.28, k)); p[arm] = lerp(-1.57, 1.9, k); me.rot = way * 0.1 * k; });
        left = from - 0.28;
        if (i === 0) friend.pose.eyes = 'wide';
        let dab = 0;
        at = () => { const q = to(); return { x: q.x + dab * s, y: q.y + Math.abs(dab) * 0.5 * s }; };
        await animate(620, g, t => { dab = 1.3 * Math.sin(t * 6 * Math.PI); p[arm] = 1.9 + 0.1 * dab; if (t > 0.5) rust(friend, 1 - i); });
        rust(friend, 1 - i);
        friend.pose.eyes = i ? 'closed' : 'center';
        // (Wet straw is no good to anybody: it goes on the heap.)
        k = 0;
        at = () => between(to(), ground(), k, 1);
        const high = (i + 1) * 0.3;
        await animate(260, g, t => { k = t * t; p[arm] = lerp(1.9, 1.2, t); me.rot = way * 0.1 * (1 - t); });
        heap.high = high;
        if (i) break;
        at = () => null;
        await animate(220, g, t => { p[arm] = lerp(1.2, -1.57, easeInOut(t)); });
      }
      props.delete(hand);
      p.armsFront = false;
      fx.star(friend.x, friend.y - (friend.shape.bh + friend.shape.leg + 2) * friend.s, 460, { color: '#FFFFFF' });
      // All dry. But now he feels so light.
      let shed = 0;
      await animate(520, g, t => {
        filled(me, lerp(left, LOW, easeInOut(t))); heap.high = lerp(0.6, 1, t);
        if (t < 0.8 && clockNow() - shed > 60) { shed = clockNow(); trickles(me, chest, 1, strawOf(me)); }
      });
      p.eyes = 'down';
      friend.pose.eyes = toward(-way);
    }
    // He loses it, and doesn't know where he leaks.
    async function leaks() {
      let shed = 0;
      p.eyes = 'center';
      await animate(1700, g, t => {
        filled(me, lerp(1, LOW, t));
        heap.high = t;
        if (t > 0.3) p.eyes = 'down';
        if (clockNow() - shed < 70) return;
        shed = clockNow();
        trickles(me, () => { const a = chest(), b = ground(); return { x: lerp(a.x, b.x, 0.7), y: a.y + s }; }, 2, strawOf(me));
      });
      if (!friend) return;
      friend.pose.eyes = 'wide';
      p.eyes = toward(way);
      await wait(360, g);
      friend.pose.eyes = toward(-way);
    }

    // ---------- and how it goes on ----------
    // In with it again, one handful after another.
    const HANDFULS = 4;
    let k = 0;
    hand = handful(me, () => (k > 0 && k < 1 ? between(ground(), chest(), k, 5) : null));
    for (let i = 0; i < HANDFULS; i++) {
      const was = heap.high, full = lerp(LOW, 1, i / HANDFULS);
      await animate(330, g, t => {
        k = t;
        if (friend) friend.bob = -Math.round(1.4 * Math.sin(Math.PI * t)) * friend.s; else p[arm] = lerp(0.5, 1.6, t);
        heap.high = clamp(lerp(was, was - 1 / (HANDFULS + 2), t * 3), 0, 1);
        hand.angle = t * 3;
      });
      k = 0;
      filled(me, lerp(LOW, 1, (i + 1) / HANDFULS));
      if (full < 1) pulse(me, 'stretch');
      p.eyes = i < 2 ? 'down' : toward(way);
      await wait(110, g);
    }
    setShape(me, 'normal', 'front');
    p.armL = p.armR = 'side';
    if (friend) friend.bob = 0;
    p.eyes = 'closed';
    await wait(420, g);
    // That's it. Thank you. (And one more. And one for luck.)
    for (const [i, look] of ROUNDS.entries()) {
      p.eyes = 'center';
      const was = heap.high;
      await animate(360, g, t => { k = t; if (friend) friend.bob = -Math.round(1.4 * Math.sin(Math.PI * t)) * friend.s; heap.high = lerp(was, i ? 0 : was / 2, t); hand.angle = t * 3; });
      k = 0;
      if (i) puts(me, look); else { p.variant = look; pulse(me, 'squash'); }
      sheds(me, me.x, me.y - 9 * s, 3, 14);
      p.eyes = 'wide';
      await wait(i ? 300 : 420, g);
    }
    props.delete(heap); props.delete(hand);
    if (friend) { friend.bob = 0; friend.pose.eyes = 'wide'; }
    // It can't hold that.
    await animate(620, g, t => { me.rot = 0.06 * Math.sin(t * 10 * Math.PI) * t; me.shape.bh = me.target.bh + Math.round(Math.sin(t * 12 * Math.PI) * t); });
    me.rot = 0;
    puts(me, null);
    for (const [x, n] of [[-6, 7], [6, 7], [0, 10]]) sheds(me, me.x + x * s, me.y - 9 * s, n, 34);
    pulse(me, 'stretch');
    if (friend) friend.pose.eyes = 'closed';
    p.eyes = 'closed';
    await animate(560, g, t => { cheers(me, t); me.jump = 3 * s * 4 * t * (1 - t); });
    me.jump = 0;
    pulse(me, 'squash');
    Object.assign(p, { armL: 'side', armR: 'side' });
    p.eyes = friend ? toward(way) : 'center';
    if (friend) { friend.pose.eyes = toward(-way); fx.heart((me.x + friend.x) / 2, me.y - 15 * s, s); }
    await wait(620, g);
  } finally {
    props.delete(heap); props.delete(hand);
    if (tin) rust(friend, 0);
    inOrder(g0);
    if (friend && isCurrent(guest0)) { friend.pose.eyes = 'center'; friend.bob = 0; }
  }
}

// (When a friend last helped is kept with it, for all who can start it: metAt, withFriend.)
const toomuchstraw = {
  label: 'Too much straw',
  size: ['small', 'medium'],
  partners: ['tin-man'],
  idle: g => withFriend(g, stuffed, placeBeside, toomuchstraw),
};
export default toomuchstraw;
