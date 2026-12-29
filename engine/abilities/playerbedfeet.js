// How the two of a duel with beds get about (playerbedfight.js), and what each has in its hand. They play as people do who have the keys under their fingers: the
// legs do one thing and the hand another, at the same time. So whoever moves somebody only says where it wants to go (b.go), that it jumps, or that it is
// thrown; and once in every frame, after everybody has said that and before anything is drawn, `frame` moves the body. Nothing else does.
// Not an ability itself.
//
// Speeds are its pixels at screen size a second, up is more. What there is to stand on and what is in the way the ground says (playerground.js).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, tick, animate, easeOut } from '../core.js';
import { handPoint, pulse, setShape, snapShape } from '../companion.js';
import { BLOCK } from './playercover.js';
import { drawBaseBlock, toolOf } from './playerbaseparts.js';
import { wide } from './playerground.js';
import { dust } from './playerbox.js';
import { hold, inHand, pointing } from './playersewing.js';
import { along } from './weapons.js';

export const SPEED = 82;                // how fast it runs
const STARTS = 1100, STEERS = 330;      // how quickly it gets that fast on the ground, and turns round up in the air
export const FALLS = 420;                      // (as in playerground.js)
const OVER = 1.3;                       // so many blocks high it jumps: onto one, never onto two
export const BLADE = 12;                // the sword, from the fist to its tip, its maker's pixels
export const READY = [0.8, 0.75];       // how it holds what it has in its hand while it runs: the arm, and where that points

export function makeFeet(D, ground, pair, bedAt) {
  const { step, face } = D.support, big = Math.max(...pair.map(q => q.s));
  // So fast it goes up for a jump that gets it `blocks` high.
  const upTo = blocks => Math.sqrt(2 * FALLS * blocks * BLOCK * big / env.S);
  for (const q of pair) q.b = { vx: 0, vy: 0, go: 0, up: true, side: 0, off: false, air: false, still: 0, stun: 0, lean: 0, blocked: 0, slips: 0, on: false, quick: 1, flung: false, turns: null };

  // ---------- its body ----------
  // Nobody gets behind a bed: from its middle on it's the back of the cover.
  const ends = q => {
    const [l, r] = pair.map(bedAt), edge = q.b.edge;
    if (q.b.offTop && q.b.air) {
      const o = ground.base.geom(), extra = 20 * q.s;
      if (o) return q.b.offTop < 0 ? [Math.max(o.x1 + 5 * q.s, l - extra), r] : [l, Math.min(o.x2 - 5 * q.s, r + extra)];
    }
    if (!edge) return [l, r];
    const x = edge.x() + edge.dir * (edge.out ? 11 : -5) * q.s;
    return edge.dir > 0 ? [l, x] : [x, r];
  };
  function frame(q, now, dt) {
    const { me, b } = q, U = env.S;
    if (!b.on || me.held || me.atHome || q.f.heldBy || now < b.still || !dt) return;
    const stunned = now < b.stun, go = stunned ? 0 : b.go * b.quick, [lo, hi] = ends(q);
    if (crowded(q)) { const out = outOf(q); if (q.f.act) q.f.act.cut = true; leaves(q, 40); Object.assign(b, { vx: 66 * out, go: 0, stun: now + 170 }); }
    if (!me.anchor && !b.air) Object.assign(b, { air: true, vy: 0 });      // (what it stood on has gone)
    if (b.air) {
      // A winner can walk under a tumble after take-off. On contact
      // carry the supported part of this step into the next one. Lose
      // downward speed and roll clear before falling again. Never add
      // the whole clearance to the arc on successive frames.
      if (b.rolls && me.jump > 0 && b.vy < 0) {
        me.y -= Math.min(me.jump, -b.vy * dt * U);
        b.vy = 0;
        b.stun = Math.max(b.stun, now + 240);
      }
      if (q.state === 'down' || q.foe.state === 'down') me.jump = 0;
      // (It has come down on the other one's head: off to one side, or where that is no way out, to the other. Flung up past that head it goes on where it was going.)
      if (me.jump > 0 && !((b.flung || b.rolls) && b.vy > 0)) {
        b.vy = Math.max(b.vy, 0);
        b.slips ||= Math.sign(b.vx) || Math.sign(me.x - q.foe.me.x) || q.dir;
        if (b.side === b.slips || me.x <= lo + 2 * U && b.slips < 0 || me.x >= hi - 2 * U && b.slips > 0) b.slips = -b.slips;
        b.side = 0;
        if (b.vx * b.slips < 50) b.vx = 50 * b.slips;
        // (And where neither is one, in a hole that is no wider than the two of them: a hop off that head, and out of there.)
        b.sits ??= now;
        if (now - b.sits > 260) Object.assign(b, { vy: upTo(OVER), sits: null });
      } else if (b.flung && b.slips && b.vy < 0) b.vx = clamp(b.vx, -12, 12);       // (clear of that head: down right beside it)
      else if (!stunned && !b.flung) b.vx += clamp(go - b.vx, -STEERS * dt, STEERS * dt);
      const to = me.x + b.vx * U * dt;
      if (to < lo && b.vx < 0 || to > hi && b.vx > 0) b.vx = 0;
      const fast = b.vy, { target, pose: { eyes, armL } } = me, down = ground.glides(me, b, dt);
      me.pose.legs = me.view === 'side' ? 'walk' : 'spread';
      if (down) {
        // (It goes on with what it was at.)
        Object.assign(b, { air: false, offTop: 0, vy: 0, side: 0, slips: 0, sits: null, flung: false });
        upright(q);
        me.target = target;
        Object.assign(me.pose, { legs: 'stand', eyes, armL, armR: q.arm[0] });
        if (stunned) { b.vx *= 0.35; b.stun = Math.min(b.stun, now + 60); }
        if (fast < -70) { pulse(me, me.view === 'side' ? 'sideSquash' : 'squash'); dust(me, () => me, 0, 2); }
      } else if (b.off && !b.edge) {
        // (What it was up over has come up past it, a window that was moved: there it stands on it again.)
        upright(q);
        Object.assign(b, { off: false, air: false, vx: 0, vy: 0, stun: 0, side: 0, slips: 0, sits: null, flung: false });
        if (ground.base.geom()) ground.puts(me, clamp(me.x, lo, hi)); else b.on = false;
      }
    } else {
      b.vx += clamp(go - b.vx, -STARTS * dt, STARTS * dt);
      let dx = b.vx * U * dt;
      dx = clamp(me.x + dx, Math.min(lo, me.x), Math.max(hi, me.x)) - me.x;
      const did = step(D, me, dx), way = Math.sign(dx);
      if (Math.abs(did) < 0.4 * Math.abs(dx) && Math.abs(dx) > 0.1) {
        // (Over the edge of what it stands on; on to something right beside it that is as high; or something is in its way.)
        const x = me.x + way * 1.5 * U, up = ground.top(x).high - ground.feet(me), own = ground.has(me.anchor.ledge) && me.anchor.ledge.geom();
        if (own && up < -U) leaves(q, 0); else if (own && up < U && (x < own.x1 || x > own.x2)) leaves(q, 25); else { b.blocked = now; b.vx = 0; }
      }
    }
    // Pinned between a step and the other body, spring out of the
    // shuffle instead of repeatedly trying the same blocked step.
    const moves = Math.abs(me.x - b.wasX) > 0.6 * U || !Number.isFinite(b.wasX);
    if (moves || b.air || stunned || q.f.doing !== 'dances') { b.wasX = me.x; b.since = now; }
    // The last move name stays on the winner until the loser is down.
    // Once decided, standing beside a step is no longer a blocked dance.
    else if (!D.decided && !D.stop && now - b.since > 280) {
      const way = Math.sign(me.x - q.foe.me.x) || q.dir;
      const up = rise(q, way);
      jumps(q, { blocks: up ? OVER : 0.55, vx: (up && !canHop(up) ? -way : way) * 55 });
    }
    // (Whatever it had to do with its hand is over: it holds what it has in it as it always does.)
    if (q.held && now - q.aimed > 40 && me.alpha > 0) { const k = Math.min(1, 14 * dt), was = q.aimed; aims(q, lerp(q.arm[0], READY[0], k), lerp(q.arm[1], READY[1], k)); q.aimed = was; }
    // It leans into its run a little, and back from a blow. (Not one that turns over and over.)
    if (b.rolls) return;
    if (b.turns) { me.rotAround = 'center'; me.rot = b.turns.way * 2 * Math.PI * clamp((now - b.turns.t0) / b.turns.ms, 0, 1); return; }
    const lean = b.lean + (stunned ? 0.26 * Math.sign(b.vx) : 0.07 * clamp(b.vx / SPEED, -1, 1));
    me.rot = lerp(me.rot, lean, Math.min(1, 16 * dt));
    if (Math.abs(me.rot) < 0.004) me.rot = 0;
  }
  // Once round in the air, or whatever has become of that, and on its feet again.
  function upright({ me, b }) { if (b.turns) { b.turns = null; Object.assign(me, { rot: 0, rotAround: 'feet' }); } }
  // Two on one step of a cover, and no room there for both of them: whoever is further out goes on down from it.
  const outOf = ({ me }) => { const at = pair.map(bedAt).reduce((a, x) => (Math.abs(x - me.x) < Math.abs(a - me.x) ? x : a)); return Math.sign(me.x - at) || 1; };
  function crowded(q) {
    const { me, b } = q, o = q.foe.me, ledge = me.anchor?.ledge, U = env.S;
    if (b.air || q.foe.b.air || !q.foe.b.on || !ledge || ledge.id === ground.base.id || o.anchor?.ledge !== ledge || Math.abs(o.x - me.x) > 6 * U) return false;
    const room = ground.free(me, ledge), out = outOf(q), further = (me.x - o.x) * out;
    return !!room && room.hi - room.lo < 8 * U && (further > 0 || further === 0 && pair[0] === q);
  }
  function leaves({ me, b }, vy) {
    Object.assign(b, { air: true, vy, side: 0, slips: 0, sits: null, up: true });
    Object.assign(me, { y: me.y - me.jump, jump: 0, anchor: null, dest: null, moving: true });
  }
  // Up it goes, `blocks` high. vx: that fast across from the first moment on.
  function jumps(q, { blocks = OVER, vx = q.b.vx } = {}) {
    if (q.b.air || !q.me.anchor) return false;
    q.b.vx = vx;
    leaves(q, upTo(blocks));
    return true;
  }
  // Thrown by a blow: for a moment it hangs where it is, and then it goes, and can do nothing about it until it is down. turns: once over and over meanwhile, that way.
  function thrown(q, vx, vy, still = 45, turns = 0) {
    const now = clockNow(), { b } = q;
    upright(q);
    leaves(q, vy);
    Object.assign(b, { vx, go: 0, still: now + still, stun: now + still + 2000 * vy / FALLS + 120, up: false, lean: 0, flung: false, turns: turns ? { way: turns, t0: now + still, ms: 2000 * vy / FALLS } : null });
  }
  // Flung up in an arc that it has chosen itself (leap in playerground.js): it goes just like that, whatever it wants on the way.
  function flings(q, { vx, vy }) {
    upright(q);
    leaves(q, vy);
    Object.assign(q.b, { vx, go: 0, still: 0, stun: 0, lean: 0, flung: true });
  }
  const falls = q => q.b.air || clockNow() < q.b.stun;

  // How much higher than its feet the next thing in that direction is, screen pixels; 0: nothing in its way right there.
  function rise({ me }, way, far = 7) {
    const up = ground.feet(me), high = (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
    return Math.max(0, ...ground.boxes().filter(o => o.t > up + 0.5 && o.b < up + high && (way > 0 ? o.l >= me.x && o.l - me.x < wide(me) + far * env.S : o.r <= me.x && me.x - o.r < wide(me) + far * env.S)).map(o => o.t - up));
  }
  const canHop = high => high <= OVER * BLOCK * big;
  // To x() on screen, up and down whatever steps there are. fast: of its speed; climbs: false, it stops at the first one; back: it goes backwards, its eyes
  // on the other one; until: something that ends it. True: it is there. (False as well
  // where it gets no further for a moment, whatever is in its way: q.stuck says when that was.)
  async function runs(g, q, x, { fast = 1, near = 1.5, ms = 3000, climbs = true, back = false, until = null } = {}) {
    const { me, b } = q, t0 = clockNow();
    let seen = { x: me.x, t: t0 };
    try {
      for (;;) {
        const d = x() - me.x, way = Math.sign(d), now = clockNow();
        if (Math.abs(d) < near * env.S && !b.air) return true;
        if (until?.() || now - t0 > ms) return false;
        if (b.air || now < b.still || Math.abs(me.x - seen.x) > 1.5 * env.S) seen = { x: me.x, t: now }; else if (now - seen.t > 200) { q.stuck = now; return false; }
        face(me, back ? q.foe.me : { x: me.x + 99 * way });
        b.go = way * SPEED * fast * clamp(Math.abs(d) / (6 * env.S), 0.3, 1);
        const high = b.air ? 0 : rise(q, way);
        if (high && (!climbs || !canHop(high))) { if (clockNow() - b.blocked < 60) return false; } else if (high) jumps(q);
        await tick(g);
      }
    } finally { b.go = 0; }
  }
  // Until it stands. (Nothing keeps it up for longer than that.)
  async function lands(g, q) { for (const t0 = clockNow(); falls(q) && clockNow() - t0 < 3000;) await tick(g); }
  // Whether it is down between two faces that are both too high for it.
  const shut = q => !q.b.air && [-1, 1].every(way => { const high = rise(q, way, 3); return high && !canHop(high); });

  // The ordinary turn takes several pictures. Get right round before
  // drawing the sword back, even when they cross in mid-jump.
  function facesFoe(q) {
    const { me, foe } = q;
    face(me, foe.me);
    if (me.view === 'side' && me.face === me.target.face) return false;
    snapShape(me);
    return true;
  }

  // Keep the tip out of the other body, even while leaning back from
  // a blow. Active swings and strokes against blocks own their angles.
  function guards(q, now, dt) {
    const { me, foe, held, hand } = q;
    if (!held?.shown || !q.b.on || q.state !== 'up' || q.swinging || now - q.striking <= 40 || !['sword', 'axe', 'pickaxe', 'gem'].includes(hand)) {
      q.close = false; q.guard = 0;
      return;
    }
    // Let them dance around the length of a blade without changing
    // their minds every step. Raise or lower the guard over 90 ms.
    const gap = Math.abs(me.x - foe.me.x) / me.s;
    q.close = foe.b.on && (q.close ? gap < BLADE + 5 : gap <= BLADE + 3) && Math.abs(ground.feet(me) - ground.feet(foe.me)) <= 16 * me.s;
    if (!q.close && !q.guard) return;
    const t = q.guard = clamp((q.guard || 0) + (q.close ? dt : -dt) / 0.09, 0, 1);
    const k = t * t * (3 - 2 * t), dir = me.view === 'side' ? me.face : 1;
    hold(me, held, lerp(q.arm[0], 0.45, k), lerp(q.arm[1], -dir * me.rot - 0.25, k));
  }

  // ---------- its hand ----------
  // One thing at a time: 'sword', a tool (playercover.js says which for what; 'gem': the better pickaxe), { block: what it is made of }, or { draws(me, hand, angle, u) },
  // something of its own (playerbedkit.js); null: nothing.
  function takesUp(q) {
    if (q.held && q.hand) return;
    q.held = inHand(q.f.g, (hand, angle, u) => {
      const it = q.hand;
      if (!it) return;
      if (it.draws) it.draws(q.me, hand, angle, u);
      else if (it.block) drawBaseBlock(q.me, hand.x - BLOCK / 4 * u, hand.y + 1.5 * u, u / 2, { of: it.block, cloth: q.cloth });
      else toolOf(q.me, it === 'gem' ? 'pickaxe' : it, it === 'gem')(hand, angle, u);
    });
    q.held.size = 1;
  }
  const has = (q, what) => q.hand === what || !!what?.block && q.hand?.block === what.block;
  // Something else in its hand, in `ms`: down with the one, up with the other.
  async function takes(g, q, what, ms = 150) {
    if (has(q, what)) return;
    await animate(ms / 2, g, t => { q.held.size = 1 - 0.75 * t; aims(q, lerp(q.arm[0], 0.2, t), q.arm[1]); });
    q.hand = what;
    await animate(ms / 2, g, t => { q.held.size = 0.25 + 0.75 * easeOut(t); });
    q.held.size = 1;
  }
  // (At once, when something else has to be quick.)
  const grabs = (q, what) => { q.hand = what; if (q.held) q.held.size = 1; };
  // Its arm so far out from hanging down, and what is in that hand pointing there (from straight up toward where it looks).
  function aims(q, out, tilt) { q.arm = [out, tilt]; q.aimed = clockNow(); if (q.held) hold(q.me, q.held, out, tilt); }
  // Points along what is in its hand as it is drawn: 0 at the fist, 1 at its tip.
  function blade(q) { const hand = handPoint(q.me, 'R'), a = pointing(q.me, q.held?.tilt ?? 0); return k => along(q.me, hand, a, k * BLADE); }
  // Empty hands, and it stands as it does.
  function rests(q) {
    const { me, b } = q;
    Object.assign(b, { go: 0, lean: 0 });
    Object.assign(me, { rotAround: 'feet' });
    if (me.view === 'front' && me.target.view === 'front') setShape(me, 'normal', 'front');
  }

  return { frame, facesFoe, guards, jumps, thrown, flings, upright, falls, rise, canHop, shut, runs, lands, takesUp, takes, grabs, aims, blade, rests, face, upTo };
}
