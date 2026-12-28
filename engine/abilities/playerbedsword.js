// The sword in a duel with beds (playerbedfight.js): quick cuts, one after the other, and what each does to the other one. Not an ability itself.
//
// A cut counts where it is seen to count: in the frame in which the blade as it is drawn first is on the other one, with nothing solid in between. So nobody is
// ever hit from afar, and one that has just hopped back sees it go by in front of its nose. What a hit costs, what flies and what it looks like is the
// duel's own (standIn in engine/fights.js); where it sends the other one is settled here.

import { clockNow } from '../clock.js';
import { env, chance, clamp, lerp, rand, animate, tick, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { BLADE, READY, SPEED } from './playerbedfeet.js';

// The cuts: from where to where the arm goes, and the blade with it (from straight up toward the other one), and how far that sends whom it hits: across and up,
// its pixels at screen size a second. One comes down, the next comes back up, and one that comes out of a jump is harder.
const CUTS = {
  down: { from: [2.75, -0.55], to: [0.75, 2.05], sends: [44, 52] },
  up: { from: [0.35, 2.5], to: [2.35, 0.25], sends: [44, 60] },
  jump: { from: [3.1, -0.9], to: [0.6, 2.2], sends: [82, 86] },
};
const RAISE = 75, STRIKE = 95, AFTER = 85;     // ms: back with it, through, and ready again
const AHEAD = 0.12;                            // seconds from the decision until the blade is there
const SWEEP = ['#FFFFFF', '#EEF4FA', '#CBD8E6'];

export function makeSword(F) {
  const { D, ground, feet, RULES } = F, { standIn } = D.support, bodyOf = me => ({ w: (me.shape.bw / 2 + 0.5) * me.s, low: me.y - me.jump, top: me.y - me.jump - (me.shape.bh + me.shape.leg) * me.s });
  // From middle to middle so far a cut gets, and so far it surely does.
  const reach = q => (BLADE + 3.5) * q.me.s + bodyOf(q.foe.me).w, up = o => o.state === 'up' && o.me.alpha >= 0.5 && !o.f.heldBy;
  // Whether the other one will be where the blade is by then, as both of them move now. more: so many pixels further off (or nearer: below 0).
  function inReach(q, more = 0) {
    const { me } = q, o = q.foe, dir = Math.sign(o.me.x - me.x) || 1, closing = dir * (q.b.vx - o.b.vx) * AHEAD, d = Math.abs(o.me.x - me.x) / env.S - closing;
    const rises = Math.abs(ground.feet(o.me) + (o.b.air ? o.b.vy * AHEAD * env.S : 0) - ground.feet(me)) / env.S;
    return up(o) && d <= reach(q) / env.S - 2.5 + more && rises < 13 && !ground.between(handPoint(me, 'R'), { x: o.me.x, y: o.me.y - o.me.jump - 8 * o.me.s });
  }
  // Where the blade is on the other one, if it is.
  function touches(q) {
    const o = q.foe.me, { w, low, top } = bodyOf(o), hand = handPoint(q.me, 'R'), at = feet.blade(q), air = 0.6 * env.S;
    if (!up(q.foe)) return null;
    for (const k of [1, 0.85, 0.7, 0.55, 0.4, 0.2]) { const p = at(k); if (Math.abs(p.x - o.x) <= w + air && p.y >= top - air && p.y <= low + air && !ground.between(hand, p)) return { x: clamp(p.x, o.x - w * 0.7, o.x + w * 0.7), y: p.y }; }
    return null;
  }
  // What kind of end it would be with this one: down off a cover, caught as it runs away or at the other one's bed, several in a row; else a plain one.
  const ending = (q, how) => (how === 'jump' && q.high ? 'top' : q.foe.flees || clockNow() - q.foe.fled < 1500 ? 'run' : q.foe.raiding ? 'caught' : q.row ? 'row' : 'plain');
  // One cut. how: one of CUTS; harder: that much further it sends; also: what else it does when it lands. True: it has hit.
  async function cut(g, q, { how = 'down', harder = 1, raise = RAISE, also = null } = {}) {
    const { me } = q, o = q.foe, { from, to, sends } = CUTS[how], S = standIn(D, me, o.me), was = q.arm;
    let hit = false, last = null;
    // (Whether it touches it is seen here, not measured there.)
    S.close = false;
    // (The last blow of all is to be a good one: any other goes past, or where the other one couldn't get out of it, isn't tried.)
    const kind = ending(q, how), spoils = !F.stands(o) && o.f.hp === 1 && !(q.plan === 'any' ? kind !== F.before() : F.left().includes(kind));
    if (spoils && (o.b.air || feet.falls(o) || o.cutting)) { S.done = true; await tick(g); return false; }
    // (Whoever sees it coming, and isn't at something itself, may hop back out of it.)
    if (up(o) && !o.b.air && !feet.falls(o) && !o.cutting && (spoils || !o.flees && q.plan !== 'row') && chance(spoils ? 1 : RULES.wary[o.raiding ? 1 : F.early() ? 2 : 0])) { o.hop = clockNow() + rand(10, 45); if (o.f.act) o.f.act.cut = true; }
    q.cutting = true;
    feet.face(me, o.me);
    feet.grabs(q, 'sword');
    // (On toward it meanwhile, as long as there is room between them.)
    const goes = () => { q.b.go = q.b.air ? q.b.go : !spoils && Math.abs(o.me.x - me.x) > 10.5 * env.S ? (Math.sign(o.me.x - me.x) || 1) * SPEED * 0.75 : 0; };
    try {
      await animate(raise, g, t => { goes(); const e = easeOut(t); feet.aims(q, lerp(was[0], from[0], e), lerp(was[1], from[1], e)); q.b.lean = -0.08 * (Math.sign(o.me.x - me.x) || 1) * e; });
      await animate(STRIKE, g, t => {
        if (!hit) goes(); else q.b.go = 0;
        const e = t * t * (3 - 2 * t), tip = feet.blade(q)(1);
        feet.aims(q, lerp(from[0], to[0], e), lerp(from[1], to[1], e));
        q.b.lean = 0.12 * (Math.sign(o.me.x - me.x) || 1) * e;
        if (last) { const n = Math.ceil(Math.hypot(tip.x - last.x, tip.y - last.y) / (0.7 * me.s)); for (let i = 1; i <= n; i++) fx.emit({ kind: 'square', x: lerp(last.x, tip.x, i / n), y: lerp(last.y, tip.y, i / n), life: 170, size: 0.8, color: SWEEP[i % 3], fade: 0.9 }); }
        last = tip;
        const p = !hit && !spoils && touches(q);
        if (p) { hit = true; lands(q, S, p, sends.map(v => v * harder), how, kind); also?.(); }
      });
      if (!hit) { q.ready = clockNow() + RULES.again * F.slower(); F.tell('misses', q); }
      await animate(AFTER, g, t => { feet.aims(q, lerp(to[0], READY[0], t), lerp(to[1], READY[1], t)); q.b.lean *= 0.8; });
    } finally { q.cutting = false; q.b.lean = 0; if (!q.b.air) q.b.go = 0; }
    return hit;
  }
  function lands(q, S, at, [vx, vy], how, kind) {
    const o = q.foe, dir = Math.sign(o.me.x - q.me.x) || 1, was = o.f.hp, gap = Math.abs(o.me.x - q.me.x) / env.S;
    if (D.stop) return;
    S.at = at;
    S.hit = 1;
    if (!S.connected) return;
    F.tell('hits', q, { most: reach(q) / env.S, how, gap, left: o.f.hp, row: q.row });
    F.thrownOut(o);
    // (The one that was hit wants to hit back; the other one has had its go.)
    if (F.war?.by === q) F.war.sword = 0;
    // (Out of one's cover, or away from it: that is where it is worth hitting hard.)
    if (F.war && Math.abs(o.me.x - F.bedAt(F.war.on)) < 45 * env.S) { vx *= RULES.harder; q.ready = clockNow() + RULES.again * 1.6 * F.slower(); }
    o.next = clockNow() + rand(...RULES.revenge) * F.keen(o);
    q.row++; o.row = 0; o.hitAt = clockNow();
    if (o.state === 'down') F.ends(kind, q);
    // (The duel would knock it back in a way of its own. The last blow of all is the duel's.)
    if (o.f.hp > 0) o.f.hurt = null;
    if (o.f.hp > 0 || was <= 0) feet.thrown(o, dir * vx, vy);
  }
  return { cut, inReach, reach, up };
}
