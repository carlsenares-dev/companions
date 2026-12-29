// At the other one's bed, in a duel with beds (playerbedfight.js): over the other one, to its cover, block by block through it, each with what it takes, two blocks of one's own
// behind one's back, and at last the bed; and what the one whose bed it is does about that. Not an ability itself.
//
// What a block takes, and that it is whole again as soon as nobody goes on with it, is in playercover.js. Whoever works on one does it from the side, its face and
// what is in its hand toward it.

import { clockNow } from '../clock.js';
import { env, clamp, chance, lerp, rand, animate, tick, wait, easeOut } from '../core.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { BLOCK, MATERIALS, inFrontOfBed } from './playercover.js';
import { CHIPS, PIECES, drawBaseBlock, drawPieces } from './playerbaseparts.js';
import { READY, SPEED } from './playerbedfeet.js';
import { wide } from './playerground.js';
import { dust } from './playerbox.js';

const STROKE = { shears: 135, axe: 240, pickaxe: 225, gem: 225 };        // ms from one stroke to the next
const BED = 432;                 // the one blow for the bed itself
const CLOSE = 3.2;               // so many blocks away whoever's bed it is can be before the one at it has to see to that first
const STAYS = 2400;              // ms that one stays that somebody has put up in between
const LASTS = 700;               // ms that blocks of one's own stay there when nobody needs them any more

// Where a block goes that would come to x (its left edge): as good as beside another one it stands right beside it. No slit is left in between: nobody's feet
// find any hold over one, and somebody would get stuck in it.
export const beside = (boxes, x, s) => x + (boxes.flatMap(o => [o.l - x - BLOCK * s, o.r - x]).find(d => Math.abs(d) < 1.5 * s) ?? 0);

export function makeRaid(F) {
  const { D, ground, feet, bedAt, stands, tell, sword } = F, { mark, bang } = D.support, near = o => (o.dir > 0 ? 1 : 0), blocks = (q, o) => Math.abs(q.me.x - o.me.x) / (BLOCK * env.S);
  const toolFor = b => (MATERIALS[b.of].fine ? 'gem' : MATERIALS[b.of].tool), pace = now => (F.late(now) ? 1.5 : 1);

  // ---------- one block, one bed ----------
  // Its hand toward a point of the screen, k of the way through one stroke with what it has in it (0 far back, 1 on it).
  function strikes(q, at, k) {
    q.striking = clockNow();
    const { me } = q, up = me.y - me.jump - 9 * me.s - at.y, ahead = Math.max(2 * me.s, Math.abs(at.x - me.x)), to = Math.atan2(ahead, up), snips = q.hand === 'shears';
    feet.aims(q, Math.PI - to + (snips ? 0.3 : 1.15) * (1 - k), to + (snips ? 0.05 + 0.25 * k : lerp(-1.25, 0.3, k)));
  }
  const strokeAt = t => (t < 0.55 ? 1 - easeOut(t / 0.55) : ((t - 0.55) / 0.45) ** 2);
  // It works on something until that is out (works(now): how far that is, 1: it's out, null: it can't), or until ends() says it has something better to do.
  async function works(g, q, { of, at, color }, step, ends) {
    const tool = toolFor({ of }), t0 = clockNow();
    let strokes = 0;
    for (;;) {
      const now = clockNow(), done = step(now), { me } = q, p = at(), t = (now - t0) / STROKE[tool], from = Math.sign(me.x - p.x) || 1;
      if (done === null || done === 1) return done === 1;
      if (ends?.()) return false;
      feet.face(me, p);
      strikes(q, p, strokeAt(t % 1));
      if (Math.floor(t) > strokes) {
        strokes = Math.floor(t);
        for (let i = 0; i < (tool === 'gem' ? 4 : 3); i++) fx.emit({ kind: 'square', x: p.x + from * 3.5 * me.s, y: p.y + rand(-2.5, 2.5) * me.s, vx: from * rand(3, 15) * me.s, vy: -rand(4, 16) * me.s, g: 60 * me.s, life: rand(240, 420), size: rand(0.8, 1.4), color: (CHIPS[of] ?? color)[i % 2], shrink: true, fade: 1 });
      }
      await tick(g);
    }
  }
  const wool = q => [q.cloth, '#FFFFFF'];

  // ---------- to the bed ----------
  // How long the work on a way in still is, ms. c: from above over that column, null: along the ground.
  // Once through the end or the roof, knock the remaining faces
  // in front of the blanket out with one stroke apiece.
  // The small cover has no inner layer at its ends. Along the ground
  // the face itself is the first hard block, so it takes the full time.
  const quick = (b, c) => inFrontOfBed(b) && (F.room > 1 || c !== null);
  const cost = (b, c) => quick(b, c) ? STROKE[toolFor(b)] : MATERIALS[b.of].digs;
  const work = (o, c) => o.cover.route(o.dir, c).filter(b => b.there).reduce((ms, b) => ms + cost(b, c), 0);
  // Which way in: the quicker one mostly, and not the one that didn't work.
  function plans(q, not) {
    const o = q.foe, side = work(o, null), top = work(o, near(o)) + 700;
    // (Where so little is left that the other one would take longer, it stays with it.)
    if (not !== undefined) { const other = not === null ? near(o) : null; return (other === null ? side : top) > (other === null ? top : side) + 500 ? not : other; }
    return chance(side <= top ? 0.85 : 0.5) ? null : near(o);
  }
  // And the quicker one from where it is now: up on that cover, or down here.
  function quicker(q) {
    const o = q.foe, high = ground.feet(q.me) > BLOCK * o.s;
    return work(o, null) + (high ? 500 : 0) <= work(o, near(o)) + (high ? 0 : 700) ? null : near(o);
  }
  // Whether whoever's bed that is has to be seen to first: it is up, near, and nothing is in between. (Now and then one takes the blow for one more block.)
  function pressed(q) {
    const o = q.foe, now = clockNow();
    if (!sword.up(o) || blocks(q, o) > CLOSE || Math.abs(ground.feet(o.me) - ground.feet(q.me)) > 12 * q.s || screened(q)) { if (now > q.dared + 500) q.dares = null; return false; }
    if (now < o.ready && blocks(q, o) < 2.4) return true;                // (just back, right beside it: that one gets it before it has looked round)
    q.dared = now; q.dares ??= F.war.rush || chance(F.RULES.dares);
    return !q.dares;
  }
  // The same exposed block can survive several raids. After two
  // interruptions, work elsewhere or defeat the defender first.
  const refused = (q, b) => !!b && q.failed?.b === b && q.failed.times >= 2;
  const blocked = q => refused(q, q.foe.cover.next(q.foe.dir, F.war.c));
  async function raids(g, q) {
    const o = q.foe, { cover } = o, W = F.war, { c } = W, over = () => F.war !== W || !stands(o) || D.stop, ends = () => over() || pressed(q);
    q.raiding = true;
    try {
      while (!ends()) {
        const b = cover.next(o.dir, c), col = b ? (o.dir > 0 ? b.at : 1 - b.at) : 1, x = c === null ? () => bedAt(o) + o.dir * (col * BLOCK + 8.5) * o.s : () => bedAt(o) + (c - 0.5) * BLOCK * o.s;
        if (refused(q, b)) {
          const other = c === null ? near(o) : null;
          W.c = cover.next(o.dir, other) === b ? 1 - near(o) : other;
          return;
        }
        await feet.runs(g, q, x, { climbs: c !== null, near: c === null ? 1.5 : 2.2, until: ends, ms: 2600, fast: 1.1 });
        await feet.lands(g, q);
        if (ends()) return;
        if (Math.abs(q.me.x - x()) > 7 * env.S) {
          // (No step left that it would get up there by: along the ground then.)
          const high = c !== null && feet.rise(q, Math.sign(x() - q.me.x));
          if (high && !feet.canHop(high)) W.c = null;
          return;
        }
        if (!W.told) { W.told = true; tell('raid', q, { way: c === null ? 'side' : 'top', kind: cover.kind }); }
        // (Whoever comes from behind has to get through this first.)
        if (c === null && !W.screen && !walled(q) && sword.up(o) && (o.me.x - q.me.x) * o.dir > 0 && blocks(q, o) > 2.2) await screens(g, q, W);
        if (!b) { await breaksIt(g, q, o, c, over); continue; }
        const hard = MATERIALS[b.of], tool = toolFor(b);
        // (There is more under it than it looked like.)
        if (b.layer === 1 && b.of !== 'wool' && !q.knows) { q.knows = true; await starts(g, q); }
        if (q.hand !== tool) await feet.takes(g, q, tool, quick(b, c) ? 80 : 150);
        const at = () => ({ x: bedAt(o) + (b.at - 0.5) * BLOCK * o.s, y: (F.base.geom()?.y ?? q.me.y) - (b.up + 0.5) * BLOCK * o.s });
        if (hard.fine && !quick(b, c)) tell('at the hard one', q);
        if (q.failed?.b !== b) q.failed = null;
        try {
          if (!await works(g, q, { of: b.of, at, color: wool(o) }, now => cover.works(q, b, now, pace(now) * hard.digs / cost(b, c)), ends)) return;
        } finally {
          if (hard.fine && b.there) q.failed = { b, times: (q.failed?.times ?? 0) + 1 };
        }
      }
    } finally { q.raiding = false; q.b.lean = 0; cover.stops(q); feet.grabs(q, 'sword'); }
  }
  // Back half a step, its eyes wide.
  async function starts(g, q) {
    const { me, b } = q, away = Math.sign(me.x - bedAt(q.foe)) || q.foe.dir;
    mark(me, BANG);
    b.vx = away * 50;
    me.pose.eyes = 'wide';
    await animate(230, g, t => { feet.aims(q, lerp(1.2, 0.5, t), 0.6); b.lean = away * 0.12 * (1 - t); });
    b.lean = 0; me.pose.eyes = 'center';
  }
  // One blow with all it has.
  async function breaksIt(g, q, o, c, over) {
    const { me } = q, side = c === null ? o.dir : 2 * c - 1;
    const at = () => ({ x: bedAt(o) + side * 4 * o.s, y: (F.base.geom()?.y ?? me.y) - 4 * o.s });
    if (o.cover.next(o.dir, c)) return;
    feet.grabs(q, 'axe');
    feet.face(me, at());
    // A repair at any point in the backswing buys another full stroke.
    const start = clockNow();
    for (;;) {
      await tick(g);
      if (over() || o.cover.next(o.dir, c)) return;
      const t = Math.min(1, (clockNow() - start) / BED), down = (t - 0.66) / 0.34;
      strikes(q, at(), t < 0.66 ? 1 - easeOut(t / 0.66) : down * down);
      q.b.lean = side * (t < 0.66 ? 0.12 * t / 0.66 : lerp(0.12, -0.14, down));
      if (t === 1) break;
    }
    q.b.lean = 0;
    F.breaks(o, q);
  }

  // ---------- blocks of one's own ----------
  // `high` of them on top of each other, the left edge of them at x on screen, on what is there `from` blocks high. They stand there until somebody gets
  // through them, or nobody needs them.
  function builds(q, x, high, from = 0) {
    const { me } = q, s = me.s, q0 = F.base.geom(), at = beside(ground.boxes(), x, s) - q0.x1, list = Array.from({ length: high }, (_, k) => ({ at: 1, up: from + k, near: 0, of: 'wool', n: 3 + from + k, there: false, since: 0, done: 0, was: 0 })), is = up => !!list[up - from]?.there, pieces = [];
    const it = { by: q, x: () => (F.base.geom()?.x1 ?? 0) + at, s, list, columns: [1], room: from + high - 1, until: Infinity, solid: (_, up) => is(up),
      next: () => list.findLast(b => b.there) ?? null,
      puts(b) { b.there = true; b.since = clockNow(); ground.changed(); },
      // Somebody works on it: as with a cover, only as long as it goes on.
      works(b, now) {
        if (!b.there) return null;
        b.done = now - b.was < 60 ? b.done + (now - b.was) * pace(now) / MATERIALS.wool.digs : 0;
        b.was = now;
        if (b.done >= 1) it.loses(b, now);
        return Math.min(1, b.done);
      },
      loses(b, now) { b.there = false; pieces.push({ b: { ...b }, now }); ground.changed(); },
      gone: () => !list.some(b => b.there),
      ends() { off(); props.delete(prop); F.own.delete(it); } };
    const off = ground.adds(it, { at, s });
    const prop = { kind: 'playercover', owner: null, me, ledge: F.base, dx: at, x, y: q0.y, draw(now) {
      const o = F.base.geom();
      if (!o) return;
      Object.assign(prop, { x: o.x1 + at, y: o.y });
      if (now > it.until) for (const b of list) if (b.there) it.loses(b, now);
      for (const b of list) if (b.there) {
        const t = clamp((now - b.since) / 150, 0, 1), size = 0.55 + 0.45 * t + 0.3 * Math.sin(Math.PI * t) * t, { ctx } = env, X = prop.x + BLOCK * s / 2, Y = prop.y - b.up * BLOCK * s;
        ctx.save(); ctx.translate(Math.round(X), Math.round(Y)); ctx.scale(size, size);
        try { drawBaseBlock(me, -BLOCK * s / 2, 0, s, { of: 'wool', n: b.n, cloth: q.cloth, worn: now - b.was < 60 ? b.done : 0, round: [!is(b.up + 1), !is(b.up + 1), !b.up, !b.up] }); } finally { ctx.restore(); }
      }
    }, drawFront(now) {
      while (pieces[0] && now - pieces[0].now >= PIECES) pieces.shift();
      for (const p of pieces) drawPieces(me, prop.x, prop.y, s, p.b, now - p.now, { cloth: q.cloth });
      if (it.gone() && !pieces.length && list.every(b => b.since)) it.ends();
    } };
    props.add(prop);
    F.own.add(it);
    return it;
  }
  // Whoever puts some of them somewhere has the sword in its hand again afterwards, whatever came in between, and what never got there leaves nothing behind.
  function leaves(q, it) {
    feet.grabs(q, 'sword');
    // Keep the fist where it placed the block. The sword starts at
    // its ready angle so raising the guard is the only turn of the blade.
    feet.aims(q, q.arm[0], READY[1]);
    if (!it) return;
    for (const b of it.list) b.since ||= 1;
    if (it.gone()) it.ends();
  }
  const clear = (o, x, s) => o.me.alpha < 0.5 || o.me.x + wide(o.me) < x || o.me.x - wide(o.me) > x + BLOCK * s;
  // Two of them behind its back, where the other one would come from: once for each time that it goes for that bed, and not as long as the last ones stand.
  const walled = q => [...F.own].some(it => it.by === q && it.screen && !it.gone());
  // At a bed it stays while the raid lasts. Out in the lane it buys
  // just enough time to eat behind it, if both blocks go up in time.
  async function screens(g, q, W = null) {
    const { me, foe: o } = q, dir = W ? o.dir : Math.sign(o.me.x - me.x) || q.dir;
    const x = dir > 0 ? me.x + wide(me) + me.s : me.x - wide(me) - me.s - BLOCK * me.s;
    if (W) W.screen = true;
    if (!clear(o, x, me.s) || !W && !open(x, me.s)) return;
    feet.face(me, { x: me.x + 99 * dir });
    feet.grabs(q, { block: 'wool' });
    const it = builds(q, x, 2);
    if (W) { it.screen = true; W.wall = it; }
    else it.until = clockNow() + 1500;
    try {
      for (const b of it.list) {
        await animate(95, g, t => { const e = Math.sin(Math.PI * t); feet.aims(q, lerp(0.8, 1.5 + 0.5 * b.up, e), 1.2); });
        if (!clear(o, it.x(), me.s) || b.up && !it.list[0].there) break;
        it.puts(b);
      }
    } finally { leaves(q, it); }
    if (!it.gone()) tell(W ? 'screen' : 'shelter', q);
  }
  // Whether blocks of its own are between it and the other one.
  const screened = q => { const it = F.war?.wall; return !!it && it.by === q && F.own.has(it) && !it.gone() && (it.x() - q.me.x) * (q.foe.me.x - it.x()) > 0; };
  // Whoever is on the wrong side of them gets through: the upper one, the lower one.
  // What stands two high between it and the other one, whoever has put that there. (Also when only the upper one is left: nobody gets through under it.)
  const wallTo = q => [...F.own].find(it => it.list[1]?.there && (it.x() + BLOCK * it.s / 2 - q.me.x) * (q.foe.me.x - it.x() - BLOCK * it.s / 2) > 0) ?? null;
  async function through(g, q) {
    const it = wallTo(q), { me } = q;
    if (!it) return;
    const from = Math.sign(me.x - it.x()) || 1, x = () => it.x() + (from > 0 ? BLOCK * it.s : 0) + from * (wide(me) + 1.5 * me.s), ends = () => !F.own.has(it) || it.gone() || D.stop;
    await feet.runs(g, q, x, { until: ends, ms: 1500 });
    await feet.lands(g, q);
    if (ends() || Math.abs(me.x - x()) > 6 * env.S) return;
    try {
      await feet.takes(g, q, 'shears', 110);
      while (!ends()) {
        const b = it.next();
        if (!await works(g, q, { of: 'wool', at: () => ({ x: it.x() + BLOCK * it.s / 2, y: (F.base.geom()?.y ?? 0) - (b.up + 0.5) * BLOCK * it.s }), color: wool(it.by) }, now => it.works(b, now), ends)) break;
        tell('through', q);
      }
    } finally { feet.grabs(q, 'sword'); }
  }

  // ---------- in between, with a block or two ----------
  // Whether there is nothing yet where a block would go, its left edge at x on screen, on something that is so high (screen pixels).
  // And no gap beside it that somebody would get stuck in.
  const open = (x, s, low = 0) => [0.1, 0.5, 0.9].every(k => ground.top(x + k * BLOCK * s).high < low + 1)
    && [o => o.l - x - BLOCK * s, o => x - o.r].every(gapTo => { const gap = Math.min(...ground.boxes().map(gapTo).filter(gap => gap > -1)); return gap < 1.5 * s || gap > BLOCK * 1.5 * s; });
  // One right in the way of the other one that is coming: over it, or round about, it isn't.
  async function blocksIt(g, q) {
    const { me } = q, o = q.foe, dir = Math.sign(o.me.x - me.x) || q.dir, s = me.s, x = dir > 0 ? me.x + wide(me) + 1.5 * s : me.x - wide(me) - 1.5 * s - BLOCK * s;
    q.built = clockNow() + rand(3500, 6500);
    if (!clear(o, x, s) || !open(x, s)) return;
    feet.face(me, o.me);
    feet.grabs(q, { block: 'wool' });
    const it = builds(q, x, 1);
    try {
      await animate(110, g, t => { const e = Math.sin(Math.PI * t); feet.aims(q, lerp(0.8, 1.6, e), 1.4); if (t > 0.45 && !it.list[0].since && clear(o, x, s)) { it.puts(it.list[0]); it.until = clockNow() + STAYS; } });
    } finally { leaves(q, it); }
  }
  // Up on two of them, one after the other under its own feet, and off the top of that down on the other one.
  async function buildsUp(g, q, jumpsAt) {
    const { me, b } = q, o = q.foe, s = me.s, x = me.x - BLOCK * s / 2;
    q.built = clockNow() + rand(5000, 9000);
    if (b.air || ground.feet(me) > 1 || !open(x, s)) return;
    const it = builds(q, x, 2);
    try {
      for (const [k, block] of it.list.entries()) {
        feet.grabs(q, { block: 'wool' });
        feet.face(me, o.me);
        b.vx = 0;
        if (!feet.jumps(q, { vx: 0 })) return;
        while (b.air && !(b.vy < 45 && ground.feet(me) >= (k + 1) * BLOCK * s)) { if (b.vy < 0 && ground.feet(me) < (k + 0.9) * BLOCK * s) return; feet.aims(q, 0.35, 2.5); await tick(g); }
        if (!clear(o, x, s) && ground.feet(o.me) < (k + 1) * BLOCK * s) return;
        it.puts(block);
        await feet.lands(g, q);
      }
    } finally { it.until = clockNow() + STAYS / 2; leaves(q, it); }
    feet.aims(q, ...READY);
    q.next = 0;
    if (sword.up(o) && blocks(q, o) < 6) await jumpsAt(g, q);
  }

  // Up to where the other one is, or out of a hole, where the way there is too high: one of its own at the foot of that, under its own feet, and on it goes.
  async function stepsUp(g, q, dir = Math.sign(q.foe.me.x - q.me.x) || -q.dir) {
    const { me, b } = q, s = me.s, low = ground.feet(me), from = Math.round(low / (BLOCK * s)), top = (from + 1) * BLOCK * s;
    q.stepped = clockNow() + 900;
    const face = Math.min(...ground.boxes().filter(o => o.b < low + 1 && o.t > low + 1 && (dir > 0 ? o.l >= me.x : o.r <= me.x)).map(o => dir * (dir > 0 ? o.l : o.r)));
    if (!Number.isFinite(face)) return;
    const mid = dir * face - dir * BLOCK * s / 2, x = mid - BLOCK * s / 2;
    await feet.runs(g, q, () => mid, { near: 0.8, ms: 600, climbs: false });
    if (b.air || Math.abs(me.x - mid) > 3 * s || Math.abs(ground.feet(me) - from * BLOCK * s) > 1 || !open(x, s, low)) return;
    const it = builds(q, x, 1, from), [block] = it.list;
    try {
      feet.grabs(q, { block: 'wool' });
      if (!feet.jumps(q, { vx: 0 })) return;
      while (b.air && !(b.vy < 45 && ground.feet(me) >= top)) { if (b.vy < 0 && ground.feet(me) < top - 0.1 * BLOCK * s) return; feet.aims(q, 0.35, 2.5); await tick(g); }
      if (clear(q.foe, x, s) || ground.feet(q.foe.me) >= top) it.puts(block);
      await feet.lands(g, q);
    } finally { it.until = clockNow() + STAYS; leaves(q, it); }
  }

  // ---------- over the other one ----------
  // Up on a block that it puts under its own feet, and from there right over the other one's head.
  async function goesOver(g, q) {
    const { me, b } = q, o = q.foe, dir = Math.sign(o.me.x - me.x) || q.dir, W = F.war;
    // (Straight past the other one: if that doesn't work a few times, the sword has to do it after all.)
    if (W?.rush && (W.hops = (W.hops ?? 0) + 1) > 3) { W.rush = false; return; }
    if (!await feet.runs(g, q, () => o.me.x - dir * 25 * env.S, { near: 3, ms: 700, until: () => Math.abs(o.me.x - me.x) < 25 * env.S })) { if (Math.abs(o.me.x - me.x) > 34 * env.S) return; }
    await feet.lands(g, q);
    feet.grabs(q, { block: 'wool' });
    try {
      if (!feet.jumps(q, { vx: dir * 12 })) return;
      while (b.vy > 25 && b.air) { feet.aims(q, 0.4, 2.4); await tick(g); }
      const x = me.x - BLOCK * me.s / 2;
      if (!b.air || !clear(o, x, me.s) || !open(x, me.s) || ground.feet(me) < BLOCK * me.s) return;
      const it = builds(q, x, 1);
      it.puts(it.list[0]); it.until = clockNow() + LASTS + 600;
    } finally { leaves(q); }
    await feet.lands(g, q);
    feet.face(me, o.me);
    b.go = dir * SPEED;
    tell('over', q);
    if (F.war) F.war.over = true;
    try { feet.jumps(q, { blocks: 1.5, vx: dir * SPEED * 1.1 }); await tick(g); while (b.air) await tick(g); } finally { b.go = 0; }
  }

  // ---------- what the one whose bed it is mends ----------
  // Where something is open, the innermost first.
  const hole = q => [null, near(q)].map(c => q.cover.gap(q.dir, c)).find(b => b && b.since > 0) ?? null;
  async function closes(g, q, ends) {
    const { me } = q, b = hole(q);
    if (!b) return;
    const col = q.dir > 0 ? b.at : 1 - b.at, high = b.up > 0, x = high ? () => bedAt(q) + q.dir * (col + 0.5) * BLOCK * q.s : () => bedAt(q) + q.dir * (col * BLOCK + 9) * q.s;
    await feet.runs(g, q, x, { climbs: high, near: 3, until: ends, ms: 1300 });
    if (ends()) return;
    feet.face(me, { x: bedAt(q) });
    try {
      await feet.takes(g, q, { block: 'wool' }, 110);
      await animate(120, g, t => { const e = Math.sin(Math.PI * t); feet.aims(q, lerp(0.8, 1.6, e), 1.3); });
      if (q.cover.fill(b, clockNow())) { q.fills--; dust(me, () => ({ x: bedAt(q) + (b.at - 0.5) * BLOCK * q.s, y: me.y }), 0, 2); }
    } finally { leaves(q); }
    await wait(40, g);
  }
  return { raids, blocked, plans, quicker, screened, screens, wallTo, through, blocksIt, buildsUp, stepsUp, goesOver, closes, hole, work, blocks, builds, open, clear, leaves };
}
