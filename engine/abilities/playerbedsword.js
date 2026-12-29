// The sword in a duel with beds (playerbedfight.js): quick cuts, one after the other, and what each does to the other one. Not an ability itself.
//
// A cut counts where it is seen to count: in the frame in which the blade as it is drawn first is on the other one, with nothing solid in between. So nobody is
// ever hit from afar, and one that has just hopped back sees it go by in front of its nose. What a hit costs, what flies and what it looks like is the
// duel's own (standIn in engine/fights.js); where it sends the other one is settled here.

import { clockNow } from '../clock.js';
import { env, chance, clamp, lerp, rand, animate, tick, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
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
const SWEEP = [['#C3D2E2', 0.62, 0.62], ['#FFFFFF', 0.95, 0.24]];   // what the blade leaves behind it in the air: its color, how much of it one sees, and how deep it is there (of the blade)
const FADES = 130, STEPS = 4;                  // ms that it stays; and how many places of the blade between two pictures

// The sweep of one cut: a curved band along the way of the blade, as deep as that where it is now, and thin at the other end.
function sweeps() {
  const points = [];
  const it = { kind: 'sweep', owner: null, x: 0, y: 0, over: false, adds: blade => points.push({ low: blade, tip: blade(1.04), t: clockNow() }), drawFront(now) {
    while (points[0] && now - points[0].t > FADES) points.shift();
    const n = points.length - 1, { ctx } = env;
    if (n < 2) { if (it.over) props.delete(it); return; }
    ctx.save();
    for (const [color, alpha, deep] of SWEEP) {
      ctx.fillStyle = color; ctx.globalAlpha = alpha * (1 - (now - points[n].t) / FADES);
      ctx.beginPath();
      for (const { tip } of points) ctx.lineTo(tip.x, tip.y);
      for (let i = n; i >= 0; i--) { const p = points[i].low(1.04 - deep * (i / n)); ctx.lineTo(p.x, p.y); }
      ctx.fill();
    }
    ctx.restore();
  } };
  props.add(it);
  return it;
}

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
    if (!up(q.foe) || clockNow() < q.foe.safeUntil || Math.abs(o.x - q.me.x) > reach(q) + env.S) return null;
    for (const k of [1, 0.85, 0.7, 0.55, 0.4, 0.2]) { const p = at(k); if (Math.abs(p.x - o.x) <= w + air && p.y >= top - air && p.y <= low + air && !ground.between(hand, p)) return { x: clamp(p.x, o.x - w * 0.7, o.x + w * 0.7), y: p.y }; }
    return null;
  }
  // What kind of end it would be with this one: down off a cover, caught as it runs away or at the other one's bed, several in a row; else a plain one.
  const ending = (q, how) => (how === 'jump' && q.high ? 'top' : q.foe.flees || clockNow() - q.foe.fled < 1500 ? 'run' : q.foe.raiding ? 'caught' : q.row ? 'row' : 'plain');
  // The stroke itself: back with it, through, and ready again. way(): to which side it goes, -1 or 1; goes(): where its feet go meanwhile; each(): once the blade
  // has gone on a bit, with the places it has been at since the last picture; past(): once it is through.
  async function stroke(g, q, how, { raise = RAISE, way, goes = () => {}, each = () => {}, past = () => {} }) {
    // Wind up from the guard as it was drawn on the last frame.
    const { from, to } = CUTS[how], was = q.guard && typeof q.me.pose.armR === 'number' ? [q.me.pose.armR, q.held.tilt] : q.arm;
    let came = 0, sweep = null;
    q.swinging = true;
    try {
      await animate(raise, g, t => { goes(); const e = easeOut(t); feet.aims(q, lerp(was[0], from[0], e), lerp(was[1], from[1], e)); q.b.lean = -0.08 * way() * e; });
      if (q.cutting) q.cutting.winding = false;
      await animate(STRIKE, g, t => {
        goes();
        const e = t * t * (3 - 2 * t);
        sweep ??= sweeps();
        const blades = [];
        for (let i = 1; i <= STEPS; i++) { const k = lerp(came, e, i / STEPS); feet.aims(q, lerp(from[0], to[0], k), lerp(from[1], to[1], k)); blades.push(feet.blade(q)); sweep.adds(blades.at(-1)); }
        came = e;
        q.b.lean = 0.12 * way() * e;
        each(blades);
      });
      past();
      await animate(AFTER, g, t => { feet.aims(q, lerp(to[0], READY[0], t), lerp(to[1], READY[1], t)); q.b.lean *= 0.8; });
    } finally { q.swinging = false; if (sweep) sweep.over = true; q.b.lean = 0; }
  }
  // One cut. how: one of CUTS; harder: that much further it sends; also: what else it does when it lands. True: it has hit.
  async function cut(g, q, { how = 'down', harder = 1, raise = RAISE, also = null } = {}) {
    if (feet.facesFoe(q)) {
      await tick(g);
      if (!up(q.foe) || F.decided()) return false;
      feet.facesFoe(q);
    }
    const { me } = q, o = q.foe, { sends } = CUTS[how], S = standIn(D, me, o.me), way = () => Math.sign(o.me.x - me.x) || 1;
    let hit = false;
    // (Whether it touches it is seen here, not measured there.)
    S.close = false;
    // (The last blow of all is to be a good one: any other goes past, or where the other one couldn't get out of it, isn't tried.)
    const edge = F.kit.over?.(q), kind = F.requested === 'row' && q.row ? 'row' : ending(q, how), spoils = !edge && !F.stands(o) && o.f.hp === 1 && (['arrow', 'edge', 'blast', 'ball'].includes(q.plan) || !(q.plan === 'any' && !F.requested ? kind !== F.before() : F.left().includes(kind)));
    // (In small hops until then: nobody stands there and looks on.)
    if (spoils && (o.b.air || feet.falls(o) || o.cutting)) { S.done = true; if (!feet.falls(q)) feet.jumps(q, { blocks: 0.35, vx: 0 }); await tick(g); return false; }
    // (Whoever sees it coming, and isn't at something itself, may hop back out of it.)
    if (F.kit.star === o || clockNow() < o.safeUntil) { S.done = true; return false; }
    if (!o.sipping && up(o) && !o.b.air && !feet.falls(o) && !o.cutting && !edge && !F.kit.prepares(q) && (spoils || !o.flees && q.plan !== 'row') && chance(spoils ? 1 : RULES.wary[o.raiding ? 1 : F.early() ? 2 : 0])) { o.hop = clockNow() + rand(10, 45); if (o.f.act) o.f.act.cut = true; }
    q.cutting = { winding: true };
    feet.grabs(q, 'sword');
    // (On toward it meanwhile, as long as there is room between them.)
    const goes = () => { q.b.go = hit ? 0 : q.b.air ? q.b.go : !spoils && Math.abs(o.me.x - me.x) > 10.5 * env.S ? way() * SPEED * 0.75 : 0; };
    try {
      await stroke(g, q, how, { raise, way, goes, each() {
        const p = !hit && !spoils && F.kit.star !== o && touches(q);
        if (p) { hit = true; lands(q, S, p, sends.map(v => v * harder), how, kind); also?.(); }
      }, past() { if (!hit) { q.ready = clockNow() + RULES.again * F.slower(); F.tell('misses', q); } } });
    } finally { q.cutting = false; if (!q.b.air) q.b.go = 0; }
    return hit;
  }
  function lands(q, S, at, [vx, vy], how, kind) {
    const o = q.foe, dir = Math.sign(o.me.x - q.me.x) || 1, was = o.f.hp, gap = Math.abs(o.me.x - q.me.x) / env.S;
    if (!F.counts()) return;
    if (F.kit.over?.(q)) {
      S.done = true;
      F.kit.launch(q, at);
      return;
    }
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
    if (o.f.hp > 0 || was <= 0) { feet.thrown(o, dir * vx, vy); F.kit.spills(o); }
  }
  return { cut, stroke, inReach, reach, up };
}
