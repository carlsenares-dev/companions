// Fire balls in a duel with beds (playerbedfight.js, playerbedkit.js): thrown with one hand, straight on, at a cover or at the other one, who is hit by it, hops over it,
// has a block in its way or knocks it back with the sword; or thrown at one's own feet, for one great leap onto the other one's cover. Then what burns: blocks for a
// while, and whoever touches them or has been hit runs about in flames until they are out. Not an ability itself.
//
// Which blocks go and which burn is in playercover.js (fire), all it looks like in playerbaseparts.js.

import { clockNow } from '../clock.js';
import { env, chance, clamp, hash, lerp, rand, animate, easeOut, tick } from '../core.js';
import { handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { BLOCK, MATERIALS } from './playercover.js';
import { SPEED } from './playerbedfeet.js';
import { FIRE, drawFireball, flameTongue } from './playerbaseparts.js';
import { wide } from './playerground.js';
import { paint, pound } from './playersewing.js';

const FLIES = 125;               // how fast it is, its pixels at screen size a second: across the middle in half a second, so that one sees it come
const WINDS = 170, CASTS = 120;  // ms: back with it, and off
const LEADS = { over: 215, back: 235, block: 240 };        // ms before it is there that somebody does something about it
const ROUND = 4.6;               // as far as this from the middle of one the blade is on it, its pixels: half of it, and half of the blade
const AROUND = 1.3;              // so near to where it bursts wool goes that somebody has put up, in blocks
const SENDS = [56, 86];          // where it sends whom it hits: across and up
const BURNS = 2500, PANICS = [700, 1000];                  // ms that somebody burns, and that it runs to and fro first
const SINGES = 550;              // and so long after the great leap: that costs it nothing
const TOUCHES = 120, AGAIN = 1500;                         // ms at a block that burns until it has caught fire, and that it doesn't once it's out
const NEAR = 6;                  // so many blocks from a bed one is at least that throws one at its cover: it is to be seen on its way
const WORTH = 900;               // ms of work that there has to be on the way in along the ground for somebody to leap up there
const LEAP = 21, RUNS = [3.3, 11.5];                       // so many of its pixels above the cover the great leap goes; and it takes its run so many blocks from that cover, and from the bed

const BALL = { name: 'fireball', draws: (me, hand, angle, u) => drawFireball(hand.x + 2 * me.face * u, hand.y, 0.7 * u, { now: clockNow() }) };
// Where flames are on somebody: across (toward its back) and up, its pixels, and how large. None before its face.
const ON = [[-3, 1, 0.8], [2.6, 0.5, 0.7], [-3.8, 5.5, 1], [3.2, 4.6, 0.65], [-3.6, 10, 0.85]];

export function makeFire(F, kit) {
  const { D, base, ground, feet, pair, bedAt, tell, sword, raid, place, RULES } = F, tall = me => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s, halfOf = me => me.shapes.normal.bw / 2 * me.s;
  const ball = () => (kit.live?.kind === 'fireball' ? kit.live : null), near = o => (o.dir > 0 ? 1 : 0);
  // (One is kept for the leap, as long as somebody is to do that. And where only that is wanted, none is thrown.)
  const spare = q => (kit.only && !kit.asked('fireball') ? 0 : q.has.fireball) - (kit.jump && !kit.leapt && F.since() < 32000 ? 1 : 0);

  // ---------- thrown ----------
  // Off it goes from its hand to p on the screen. how: what the other one will do about it ('hit': nothing).
  function goes(q, p, how) {
    const from = handPoint(q.me, 'R'), far = Math.hypot(p.x - from.x, p.y - from.y) || 1, v = FLIES * env.S / far;
    const it = kit.live = { kind: 'fireball', by: q, to: q.foe, vx: (p.x - from.x) * v, vy: (from.y - p.y) * v, how, back: false, told: false, prop: null };
    it.prop = kit.shows('fireball', from.x, from.y, (now, o) => { drawFireball(o.x, o.y, q.me.s, { way: Math.atan2(-it.vy, it.vx), now, size: 0.85 }); return true; });
    q.has.fireball--; kit.done('fireball');
    tell('fire ball', q);
    return it;
  }
  // One throw, on the run. at(how): where to, on the screen; null: not any more.
  async function throws(g, q, at, how) {
    const { me, b } = q, inHand = kit.live = { kind: 'in hand', by: q }, first = at(how);
    let it = null;
    if (!first) { kit.live = null; return; }
    const way = Math.sign(first.x - me.x) || 1;
    feet.grabs(q, BALL);
    feet.face(me, first);
    try {
      await animate(WINDS, g, t => { const e = easeOut(t); feet.aims(q, lerp(0.8, 1.5, e), lerp(0.75, -0.5, e)); b.lean = -0.1 * way * e; b.go = way * SPEED * 0.4; });
      await animate(CASTS, g, t => {
        const e = t * t, p = at(how);
        feet.aims(q, lerp(1.5, 2, e), lerp(-0.5, 1.9, e)); b.lean = 0.12 * way * e;
        if (!it && t > 0.45 && p && kit.live === inHand) { it = goes(q, p, how); q.hand = null; }
      });
    } finally { b.go = 0; b.lean = 0; feet.grabs(q, 'sword'); if (kit.live === inHand) kit.live = null; }
  }
  const chest = (o, up = 8) => ({ x: o.me.x, y: o.me.y - o.me.jump - up * o.me.s });
  const clear = (q, p) => !ground.between(handPoint(q.me, 'R'), p);
  // What the other one will do about it. (Whoever is busy sees less of what comes.)
  // ms: how long it will be on its way: one needs so much time for it.
  function answer(o, ms = Infinity) {
    if (!sword.up(o) || o.b.flung) return 'hit';
    const [over, back, block] = RULES.answers, less = o.raiding ? 0.85 : 1, r = Math.random();
    const how = r < over * less ? 'over' : r < (over + back) * less ? 'back' : r < (over + back + block) * less && !o.raiding ? 'block' : 'hit';
    return !kit.only && ms < LEADS[how] + (feet.falls(o) && how !== 'back' ? 150 : 0) ? 'hit' : how;
  }
  // At the other one, where it will be by then. (One that hops over it: at its legs.)
  kit.atIt = atIt;
  function atIt(g, q) {
    const o = q.foe, { me } = q;
    return throws(g, q, how => {
      if (!sword.up(o)) return null;
      const p = chest(o, how === 'over' ? 3.5 : 8), ms = Math.hypot(p.x - me.x, p.y - me.y + me.jump) / (FLIES * env.S);
      // (One that does something about it stops for that.)
      return clear(q, p) ? { ...p, x: p.x + (how in LEADS ? Math.max(0, ms - LEADS[how] / 1000) : 0.5 * ms) * o.b.vx * env.S } : null;
    }, q.plan === 'ball' ? 'hit' : answer(o, 1000 * (Math.abs(o.me.x - me.x) / env.S - 10) / FLIES));
  }
  // The face of its cover that is next on the way in along the ground. null: nothing there that a fire ball takes out.
  function faceOf(o) {
    const b = o.cover.next(o.dir, null), col = b && (o.dir > 0 ? b.at : 1 - b.at);
    return b && MATERIALS[b.of].burns ? { x: bedAt(o) + o.dir * (col * BLOCK + 1.5) * o.s, y: (base.geom()?.y ?? 0) - (b.up + 0.6) * BLOCK * o.s } : null;
  }
  async function atCover(g, q) {
    const o = q.foe, W = F.war, far = () => Math.abs(q.me.x - bedAt(o)) / (BLOCK * env.S);
    if (far() > 9.5) await feet.runs(g, q, () => bedAt(o), { ms: 1200, until: () => far() < 9 || F.war !== W });
    if (F.war !== W || kit.live) return;
    W.ball = false;
    await throws(g, q, () => faceOf(o), answer(o));
  }

  // ---------- on its way ----------
  function moves(it, now, dt) {
    const o = base.geom(), U = env.S, r = it.to, n = Math.max(1, Math.ceil(Math.hypot(it.vx, it.vy) * dt / (2 * U))), boxes = ground.boxes(), { prop } = it;
    if (!o) { gone(it); return; }
    sees(it, r, o.x1 + prop.dx);
    for (let i = 0; i < n; i++) {
      prop.dx += it.vx * dt / n; prop.up += it.vy * dt / n;
      const x = o.x1 + prop.dx, { up } = prop, { me } = r;
      if (sword.up(r) && !r.f.dodging) {
        const air = Math.abs(x - me.x) - halfOf(me), low = ground.feet(me);
        if (!it.back && (me.x - x) * it.vx > 0 && meets(r, { x, y: o.y - up })) { knockedBack(it, r, x, o.y - up); return; }
        if (air < 1.5 * U && up > low - 2 * U && up < low + tall(me) + U) { hits(it, r, x, o.y - up); return; }
      }
      const box = boxes.find(b => x > b.l - U && x < b.r + U && up > b.b - U && up < b.t + U);
      if (box) { burstsAt(it, box.of.it, x, up, now); return; }
      if (up < 2 * U) { gone(it); kit.bursts(x, o.y - 2 * U, env.S, 9); return; }
      if (x < o.x1 - 8 * U || x > o.x2 + 8 * U || up > place.tall) { gone(it); return; }
    }
    if (Math.random() < 0.8) fx.emit({ kind: 'square', x: prop.dx + o.x1 + rand(-3, 3) * U, y: o.y - prop.up + rand(-3, 3) * U, vx: -it.vx * 0.12, vy: rand(-2, 6) * U, g: 20 * U, life: rand(240, 480), size: rand(0.8, 1.6), color: FIRE[Math.floor(rand(1, 4))], shrink: true, fade: 1 });
  }
  // Whether the blade, in one of the places it has been at since the last picture, is on a ball there, with nothing solid in between.
  const meets = (q, p) => !!q.swats?.some(blade => [0.2, 0.35, 0.5, 0.65, 0.8, 0.95].some(k => { const at = blade(k); return Math.hypot(at.x - p.x, at.y - p.y) <= ROUND * q.me.s; })) && !ground.between(handPoint(q.me, 'R'), p);
  const gone = it => { if (kit.live === it) kit.live = null; kit.drops(it.prop); };
  // Whoever it comes at does what it does about it, just in time, if it can.
  function sees(it, r, x) {
    // (Whoever runs toward it meets it sooner. It stops for that, though; a hop is as fast wherever it was going.)
    const fast = Math.abs(it.vx - (it.how === 'over' ? 0 : 0.16) * r.b.vx * env.S) || 1;
    if (it.told || !(it.how in LEADS) || 1000 * (Math.abs(r.me.x - x) - halfOf(r.me)) / fast > LEADS[it.how]) return;
    it.told = true;
    // (In the middle of a hop, too, one can swing at it.)
    if (!sword.up(r) || feet.falls(r) && (it.how !== 'back' || r.b.flung || clockNow() < r.b.stun) || r.cutting || (r.me.x - x) * it.vx < 0) return;
    r.answers = it;
    if (r.f.act) r.f.act.cut = true;
  }
  async function answers(g, q) {
    const it = q.answers, { me, b } = q;
    q.answers = null;
    if (kit.live !== it) return;
    const way = Math.sign(it.vx) || 1;
    feet.face(me, { x: me.x - 99 * way });
    feet.grabs(q, 'sword');
    if (it.how === 'over') {
      feet.jumps(q, { vx: -way * 34 });
      me.pose.eyes = 'down';
      await feet.lands(g, q);
      tell('over the ball', q);
    } else if (it.how === 'back') {
      // (It whirls round for one that comes from behind.)
      try { await sword.stroke(g, q, it.vy < -0.4 * Math.abs(it.vx) ? 'down' : 'up', { raise: 60, way: () => -way, goes: () => { me.nextMorph = 0; }, each: blades => { q.swats = blades; } }); } finally { q.swats = null; }
    } else await raid.blocksIt(g, q);
  }
  // Back to where it came from, quicker than it came. (That one can still hop over it.)
  function knockedBack(it, r, x, y) {
    const o = r.foe, how = chance(0.5) ? 'over' : 'hit', p = chest(o, how === 'over' ? 3.5 : 8), far = Math.hypot(p.x - x, p.y - y) || 1, v = 1.15 * FLIES * env.S / far;
    Object.assign(it, { by: r, to: o, back: true, told: false, how, vx: (p.x - x) * v, vy: (y - p.y) * v });
    r.swats = null;
    D.support.bang(x, y, env.S * 1.3);
    fx.burst(x, y, env.S, [FIRE[1], FIRE[2], '#FFFFFF'], 12, 16, 0, 300);
    tell('knocked back', r);
  }
  function hits(it, r, x, y) {
    const way = Math.sign(it.vx) || 1;
    gone(it);
    kit.bursts(x, y, env.S, 10);
    if (kit.hurts(r, 1, { x, y }, 'ball', [way * SENDS[0], SENDS[1]])) { tell('hit by the ball', r); burns(r, { later: 420 }); }
  }
  // At something solid: a cover, or a block that one of them has put up.
  function burstsAt(it, on, x, up, now) {
    const y = base.geom().y - up, q = pair.find(q => q.cover === on);
    gone(it);
    kit.bursts(x, y, env.S, 13);
    if (q) {
      // (A little into the block it has hit.)
      const at = (x - bedAt(q)) / (BLOCK * q.s) + 0.5 + 0.15 * Math.sign(it.vx), { gone: went, burning } = on.fire({ at, up: up / (BLOCK * q.s) - 0.5, near: 0.6 }, now);
      for (const b of burning) b.litBy = it.by;
      tell('ball at a cover', it.by, { kind: on.kind, gone: went.length, burning: burning.length });
    } else if (F.own.has(on)) for (const b of on.list) if (b.there && Math.abs((b.up + 0.5) * BLOCK * on.s - up) < AROUND * BLOCK * on.s) on.loses(b, now);
  }

  // ---------- the great leap ----------
  // Along with it in a run, its eyes on the ground before its feet, up in a small hop, down with it right under itself: and up it goes, over all of it, onto the other
  // one's cover.
  async function leaps(g, q) {
    const { me, b } = q, o = q.foe, W = F.war, c = near(o), x = () => bedAt(o) + (c - 0.5) * BLOCK * o.s, way = Math.sign(x() - me.x) || 1, far = () => Math.abs(me.x - x()) / (BLOCK * env.S), inHand = kit.live = { kind: 'in hand', by: q };
    if (kit.due('jump')) kit.stars(q);
    q.leapAt = clockNow() + (kit.due('jump') ? 350 : 900);                          // (so long until it tries that again, if it doesn't come to anything)
    try {
      // (From too far off a bit closer, and from too near a bit back, for the run it takes.)
      const least = F.half / BLOCK + RUNS[0], off = () => F.war !== W || F.decided();
      if (far() > RUNS[1]) await feet.runs(g, q, x, { ms: 1000, until: () => far() < RUNS[1] - 0.4 || off() });
      else if (far() < least) await feet.runs(g, q, () => x() - way * (least + 0.3) * BLOCK * env.S, { ms: 800, back: true, until: () => far() > least || off() });
      if (off() || b.air || far() > RUNS[1] || far() < least - 0.8) return;
      feet.grabs(q, BALL);
      feet.face(me, { x: x() });
      await animate(WINDS, g, t => { b.go = way * SPEED * 0.75; me.pose.eyes = 'down'; feet.aims(q, lerp(0.8, 1.5, easeOut(t)), lerp(0.75, 0.3, t)); });
      if (b.air || off() || !ground.leap(me, x(), { over: LEAP })) return;
      feet.jumps(q, { blocks: 0.55, vx: way * SPEED * 0.8 });
      await animate(95, g, t => { me.pose.eyes = 'down'; me.pose.armL = 'up'; feet.aims(q, lerp(1.5, 0.25, t * t), lerp(0.3, 2.9, t * t)); });
      // Down it goes, no further than its own feet.
      const from = handPoint(me, 'R'), y = () => base.geom()?.y ?? me.y;
      q.hand = null;
      const drop = kit.shows('fireball', from.x, from.y, (now, it) => { drawFireball(it.x, it.y, me.s, { way: Math.PI / 2, now, size: 0.85 }); return true; }), high = drop.up;
      try { await animate(60, g, t => { drop.up = lerp(high, 2 * me.s, t); drop.dx = lerp(drop.dx, me.x - (base.geom()?.x1 ?? 0) - way * 2 * me.s, t); }); } finally { kit.drops(drop); }
      if (!b.air || off()) return;
      q.has.fireball--; kit.leapt = true;
      const at = me.x - way * 2 * me.s;
      kit.bursts(at, y() - 3 * me.s, me.s, 15);
      kit.smokes(at, y(), me.s, 9, 20);
      pound(at, y(), me.s, 1.3);
      tell('leaps', q, { over: sword.up(o) && (o.me.x - me.x) * (x() - o.me.x) > 0 });
      F.lookAt(x(), y() - 60 * me.s, 900);
      // (It is a bit on fire itself as it comes down.)
      if (kit.flings(q, x(), LEAP) && await kit.rides(g, q, () => burns(q, { ms: SINGES, costs: false }))) { tell('leapt', q, { on: kit.isOn(q) }); kit.done('jump'); if (F.war === W) W.c = raid.quicker(q); }
    } finally {
      if (kit.leapt && kit.due('jump')) { kit.leapt = false; q.has.fireball ||= 1; }
      kit.star = null;
      b.go = 0;
      if (kit.live === inHand) kit.live = null;
      if (me.pose.eyes === 'down') me.pose.eyes = 'center';
      me.pose.armL = 'side';
      feet.grabs(q, 'sword');
    }
  }

  // ---------- in flames ----------
  // later: so many ms until it can run (it is still on its way down); costs: whether that is one of its hits in the end, and it runs about.
  function burns(q, { later = 0, ms = BURNS, costs = true } = {}) {
    const now = clockNow(), { me, b } = q;
    if (q.state !== 'up') return;
    if (q.fire?.costs || q.fire && !costs) { q.fire.until = Math.max(q.fire.until, now + ms); return; }
    if (q.fire) out(q, now);
    const n = Math.floor(rand(0, 90)), fire = q.fire = { since: now, until: now + ms, panics: costs ? now + later + rand(...PANICS) : 0, costs, puffs: 0 };
    if (costs) b.quick = 1.25;
    tell(costs ? 'burns' : 'singed', q);
    fire.prop = kit.shows('burning', me.x, me.y, t => {
      if (q.fire !== fire) return false;
      if (me.alpha < 0.5) return true;
      const k = clamp((t - fire.since) / 180, 0, 1) * clamp((fire.until - t) / 300, 0.35, 1), beat = Math.floor(t / 80), back = me.view === 'side' ? me.face : 1;
      ON.forEach(([dx, up, size], i) => { const p = onBody(me, back * dx, up); paint(p.x, p.y, 0, me.s, box => flameTongue(box, 0, 1, (4.4 + 2.4 * hash(beat, n, i)) * size * k, 2.7 * size, 1.1 * (hash(beat, n, i + 9) - 0.5))); });
      return true;
    });
  }
  // A place of its body on the screen, turned as that is.
  function onBody(me, dx, up) {
    const s = me.s, mid = me.rotAround === 'center' ? tall(me) / 2 : 0, v = up * s - mid, cos = Math.cos(me.rot), sin = Math.sin(me.rot);
    return { x: me.x + dx * s * cos + v * sin, y: me.y - me.jump - mid + dx * s * sin - v * cos };
  }
  kit.cool = q => out(q, clockNow());
  function out(q, now) {
    if (!q.fire) return;
    kit.drops(q.fire.prop);
    Object.assign(q, { fire: null, burnt: now });
    q.b.quick = 1;
  }
  // To and fro as fast as it can, in hops, its arms up.
  async function panics(g, q) {
    const { me, b } = q;
    let way = -Math.sign(q.foe.me.x - me.x) || q.dir, turns = clockNow() + rand(260, 420);
    try {
      while (q.fire && clockNow() < q.fire.panics && !D.stop) {
        const now = clockNow();
        if (now > turns || now - b.blocked < 40) { way = -way; turns = now + rand(260, 420); b.blocked = 0; }
        feet.face(me, { x: me.x + 99 * way });
        Object.assign(me.pose, { eyes: 'wide', armL: 'up' });
        feet.aims(q, 2.6 + 0.25 * Math.sin(now / 40), 0.4);
        b.go = way * SPEED;
        if (!b.air) feet.jumps(q, { blocks: 0.55, vx: way * SPEED * b.quick });
        await tick(g);
      }
      await feet.lands(g, q);
    } finally { b.go = 0; Object.assign(me.pose, { eyes: 'center', armL: 'side' }); }
  }
  // Whether it is at a block that burns. (Not one that it has lit itself: it knows about that.)
  function atFire(who, now) {
    const { me } = who, w = wide(me) + 0.7 * me.s, low = ground.feet(me), high = low + tall(me);
    return pair.some(q => q.cover?.blocks.some(b => {
      if (!(b.burns > now) || !b.there || b.near < 0 || b.litBy === who) return false;
      const B = BLOCK * q.s, l = bedAt(q) + (b.at - 1) * B;
      return me.x + w > l && me.x - w < l + B && (b.up + 1) * B > low - 1.5 * me.s && b.up * B < high;
    }));
  }
  function frame(now, dt) {
    const it = ball();
    if (it && now >= F.breath && dt) moves(it, now, dt);
    for (const q of pair) {
      q.swats = null;                                    // (where the blade was in this picture)
      if (q.state !== 'up') { q.answers = null; q.hot = 0; out(q, now); continue; }
      q.hot = !q.fire && q.b.on && !(now - q.burnt < AGAIN) && atFire(q, now) ? (q.hot || 0) + dt * 1000 : 0;
      if (q.hot > TOUCHES) burns(q);
      const { fire, me } = q;
      if (!fire) continue;
      if (now > fire.puffs) { fire.puffs = now + 60; const p = onBody(me, rand(-4, 4), rand(3, 13)); fx.emit({ kind: 'square', ...p, vx: rand(-3, 3) * me.s, vy: -rand(6, 14) * me.s, life: rand(420, 800), size: rand(1, 2.2), color: chance(0.3) ? FIRE[2] : '#6E6470', shrink: true, fade: 0.8 }); }
      if (now < Math.max(fire.until, F.breath)) continue;
      out(q, now);
      if (!fire.costs) { q.burnt = 0; continue; }
      // (It has cost it one of its hits, never the last one.)
      if (q.f.hp > 1) kit.hurts(q, 1, { x: me.x, y: me.y - me.jump - 5 * me.s }, 'burnt', [q.b.vx * 0.5, 34], { last: false });
      tell('burnt out', q);
    }
  }

  // How much one would like to throw one at the other one: more the longer none has been thrown.
  const likes = (q, k) => (kit.due('fireball') ? Infinity : k.guards && k.o.raiding ? 11 : 1 + 3 * clamp((F.since() - 10000) / 12000, 0, 1));
  return {
    frame,
    wars(W) { W.ball = !W.dynamite && spare(W.by) > 0 && !!faceOf(W.on) && chance(RULES.throws && kit.asked('fireball') ? 1 : RULES.throws); },
    calm() { const it = ball(); if (it) { kit.smokes(it.prop.x, it.prop.y, env.S, 3, 6); kit.drops(it.prop); } for (const q of pair) { q.answers = null; out(q, clockNow()); } },
    rows: [
      ['does something about the ball', q => (q.answers ? Infinity : 0), answers],
      ['is in flames', (q, k) => (q.fire && k.now < q.fire.panics ? 300 : 0), panics],
      ['leaps with a fire ball', (q, k) => (k.raids && k.theirBed && kit.jump && !kit.leapt && k.now > q.leapAt && q.has.fireball && !kit.live && !kit.rider && k.now >= F.breath && k.goal > F.half / BLOCK && k.goal < 13 && (kit.due('jump') || raid.work(k.o, null) > WORTH) && !k.walled && ground.feet(q.me) < 1 && !(k.higher > 1 && Math.abs(k.o.me.x - bedAt(k.o)) < 2 * BLOCK * env.S) ? (kit.due('jump') ? Infinity : 600) : 0), leaps],
      ['a fire ball at its cover', (q, k) => (k.raids && k.theirBed && F.war.ball && spare(q) > 0 && !kit.live && !kit.rider && k.now >= F.breath && k.goal > NEAR && !(k.there && k.far < 2.4) && ground.feet(q.me) < 1 && faceOf(k.o) ? (kit.due('fireball') ? Infinity : 400) : 0), atCover],
      ['a fire ball at it', (q, k) => (k.there && spare(q) > 0 && !kit.live && !kit.rider && !k.o.fire && kit.star !== k.o && k.now >= F.breath && (!F.early() || kit.due('fireball') && (k.raids || F.since() > 6500)) && k.far > 4.2 && k.far < 11 && !feet.falls(q) && (k.bed || k.theirBed || k.theirs > 1 || F.left().includes('ball')) && clear(q, chest(k.o)) ? likes(q, k) : 0), atIt],
    ],
  };
}
