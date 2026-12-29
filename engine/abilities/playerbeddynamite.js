// Dynamite in a duel with beds (playerbedfight.js, playerbedkit.js): put down at the other one's cover in passing, a cord that burns quicker and quicker, and what it
// does to blocks and to whoever is near. Whoever sees in time that somebody is about to do that goes for that one, and a hit puts it off. And nobody stands there
// and watches it burn: one runs off, hides behind a block, gets up on its own cover, stays at the other one with its sword, or jumps with it; the two never do the
// same (plansOf). Not an ability itself.
//
// Which blocks go is in playercover.js (blast), all it looks like in playerbaseparts.js.

import { clockNow } from '../clock.js';
import { env, chance, clamp, lerp, rand, animate, tick, weighted } from '../core.js';
import { setShape } from '../companion.js';
import { BANG } from '../props.js';
import { BLOCK, MATERIALS, inBlast } from './playercover.js';
import { SPEED } from './playerbedfeet.js';
import { drawDynamite } from './playerbaseparts.js';
import { wide } from './playerground.js';
import { dust } from './playerbox.js';
import { press } from './playersewing.js';

export const CORD = 1600;        // ms that the cord burns
const PUTS = 220, TOSS = 200;    // ms that it takes to put it down (a hit until then, and it stays in the hand), and from the hand to where it lies
const OUT_BY = 78, HOLDS = 1100; // so far off, its pixels, one takes it into one's hand; and ms that one has it there at the most: whoever isn't there by then has it out with the other one first
const TWICE = 1.6, ONCE = 2.4, THROWS = 3.2;     // so near, in blocks of air in between, it costs two hits, one, and nothing but one's footing
const WOOL = 1.6;                // so near blocks go that somebody has put up, from middle to middle
const SAFE = 41, OUT = 38, FOOT = 20;            // from its middle, its pixels: where nothing happens to anybody, how much further out one turns round, and right at the cover
const NEAR = 12, SWINGS = 480, RIDES = 2.6;      // whoever is to ride on it goes to and fro there: so much further out, once in so many ms; and so near it still takes it up
const SEES = [240, 480], LATE = [950, 1300];     // ms until the other one has seen it, and when it is late with that
const STAYS = 750, FURTHER = 24;                 // ms before it goes off that whoever stays at the other one has to go; and how much further off one is where the other one is out there
const LEAST = 700;               // ms of work that it has to save

const STICK = { name: 'dynamite', draws: (me, hand, angle, u) => drawDynamite(hand.x, hand.y + 3 * u, 0.62 * u, {}) };

export function makeDynamite(F, kit) {
  const { D, base, ground, feet, room, half, bedAt, tell, sword, raid, RULES } = F, { mark } = D.support, tall = me => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
  // A place of that one's cover, said as from the side that the other one comes from; and where it is on the screen, the middle of its lower edge.
  const placed = (o, at, up, near) => ({ at: o.dir > 0 ? at : 1 - at, up, near }), foot = o => placed(o, 2, 0, 2), step = o => placed(o, 2, room, 0);
  const spot = ({ on: o, place }) => ({ x: bedAt(o) + (place.at - 0.5) * BLOCK * o.s, y: (base.geom()?.y ?? 0) - place.up * BLOCK * o.s });
  const mineIs = () => (kit.live?.kind === 'dynamite' ? kit.live : null), left = it => CORD - it.burnt;
  let putting = null;              // somebody is on its way to put some down: { by, seen: when the other one has seen that, stops: whether it is in time with it }

  // What it takes off the work on a way in there, ms.
  const saves = (o, place, c) => o.cover.route(o.dir, c).filter(b => b.there && inBlast(place, b)).reduce((ms, b) => ms + MATERIALS[b.of].digs, 0);
  // (Not where it knows already that there is something behind the wool that stands it.)
  const worth = q => q.foe.cover.bed && !(q.knows && !['wool', 'hotdog'].includes(q.foe.cover.kind)) && saves(q.foe, foot(q.foe), null) >= LEAST;
  // Whether it is up on the other one's cover, and there is a step in front of it that is worth it.
  const upThere = q => { const o = q.foe; return ground.feet(q.me) >= (room + 1) * BLOCK * o.s - 1 && Math.abs(q.me.x - bedAt(o)) < 1.1 * BLOCK * o.s && !!o.cover.block(step(o).at, room - 1, 0)?.there && saves(o, step(o), o.dir > 0 ? 1 : 0) >= LEAST; };

  // ---------- how near somebody is ----------
  // Air between somebody and it, in blocks.
  function air(it, me) {
    const { x, y } = spot(it), s = it.on.s, low = me.y - me.jump, across = Math.max(0, Math.abs(me.x - x) - me.shapes.normal.bw / 2 * me.s - BLOCK / 2 * s), up = Math.max(0, y - BLOCK * s - low, low - tall(me) - y);
    return Math.hypot(across, up) / (BLOCK * s);
  }
  // Behind a block that somebody has put up in between, on the ground, or on top of the cover that it lies at the foot of: nothing happens to it there.
  function sheltered(it, me) {
    const { x } = spot(it), o = it.on;
    if (!it.high && ground.feet(me) >= (room + 1) * BLOCK * o.s - 1 && Math.abs(me.x - bedAt(o)) < 1.1 * BLOCK * o.s) return true;
    return ground.feet(me) < 0.6 * BLOCK * me.s && [...F.own].some(own => own.list[0].there && own.list[0].up === 0 && (own.x() + BLOCK / 2 * own.s - x) * (me.x - own.x() - BLOCK / 2 * own.s) > 0);
  }
  // Whether somebody has to get out of there now.
  function danger(q, now) {
    const it = mineIs();
    return !!it && now >= it.seen.get(q) && !(it.plans.get(q) === 'stays' && left(it) > STAYS) && air(it, q.me) < THROWS + 0.15 && !sheltered(it, q.me);
  }

  // What somebody does as it burns, another thing than the other one: 'stays' (at that one, which doesn't get out of there for that), 'hides' (a block in between), 'up' (on
  // top of its own cover), 'out'; and 'jump', whoever rides on it.
  function plansOf(it, q) {
    const o = q.foe, mine = it.by === q, theirs = it.plans.get(o), near = q.f.hp > 1 && kit.star !== o && sword.up(o) && Math.abs(o.me.x - q.me.x) < 6 * BLOCK * env.S, low = ground.feet(q.me) < 1;
    const ways = { stays: near ? 3 : 0, hides: !it.high && low && left(it) > 900 ? (mine ? 1.5 : 2) : 0, up: !mine && !it.high && (!low || left(it) > 1000 && !((o.me.x - q.me.x) * (bedAt(q) - o.me.x) > 0)) ? 4 : 0, out: mine ? 3 : !low && kit.star === o ? 0 : 2 };
    const can = Object.entries(ways).filter(([how, w]) => w && how !== theirs);
    return can.length ? weighted(can, ([, w]) => w)[0] : 'stays';
  }

  // One hit left. Drop the last bundle at the pursuer's feet, sprint
  // away, turn too soon and try to slip through for a cut on the last flash.
  async function risks(g, q) {
    const { me, foe: o } = q, dir = Math.sign(o.me.x - me.x) || q.dir;
    const hand = kit.live = { kind: 'in hand', by: q };
    try {
      feet.face(me, o.me);
      feet.grabs(q, STICK);
      await animate(PUTS, g, t => {
        q.b.lean = dir * 0.22 * t;
        feet.aims(q, 2.4 - 1.7 * t, t);
      });
      if (kit.live !== hand || F.decided()) return;
      const x = me.x + dir * 5 * q.s;
      const at = (x - bedAt(o)) / (BLOCK * o.s) + 0.5;
      q.has.dynamite ||= 1;
      const it = tosses(q, o, { at, up: ground.top(x).high / (BLOCK * o.s), near: 2 });
      it.plans.set(o, 'out');
      feet.grabs(q, 'sword');
      await feet.runs(g, q, () => spot(it).x - dir * 39 * q.s, { ms: 730, back: true, until: () => it !== kit.live });
      while (it === kit.live) {
        const d = (spot(it).x - me.x) / q.s;
        feet.face(me, o.me);
        q.b.go = Math.sign(d) * (Math.abs(d) > 10 ? SPEED : 22);
        q.b.lean = dir * 0.16;
        feet.aims(q, 1.35 + Math.sin(it.beat / 4) * 0.6, 0.6);
        await tick(g);
      }
    } finally {
      if (kit.live === hand) kit.live = null;
      feet.grabs(q, 'sword');
      q.b.go = q.b.lean = 0;
    }
  }

  // ---------- put down ----------
  // It goes in a small arc from its hand to its place.
  function tosses(q, o, place) {
    const { x, y } = spot({ on: o, place }), hand = { x: q.me.x + (q.me.face || 1) * 6 * q.me.s, y: q.me.y - q.me.jump - 8 * q.me.s }, now = clockNow(), late = chance(RULES.late);
    const it = kit.live = { kind: 'dynamite', by: q, on: o, place, high: place.up > 0, goes: 0, down: false, burnt: 0, beat: 0, told: false, shelters: [], plans: new Map([[q, 'out']]),
      seen: new Map([[q, now], [q.foe, now + TOSS + rand(...(late ? LATE : SEES))]]) };
    const from = { x: hand.x - x, up: y - hand.y };
    it.prop = kit.shows('dynamite', x, y, (t, p) => {
      const k = clamp(it.goes / TOSS, 0, 1), arc = 4 * 9 * o.s * k * (1 - k);
      drawDynamite(p.x + from.x * (1 - k), p.y - from.up * (1 - k) - arc, o.s, { burnt: clamp(it.burnt / CORD, 0, 1), beat: it.down ? Math.max(0, Math.sin(it.beat)) : 0, lit: true, now: t });
    });
    q.has.dynamite--;
    if (F.war) F.war.dynamite = false;
    tell('dynamite', q, { kind: o.cover.kind, at: it.high ? 'top' : 'foot' });
    F.lookAt(x, y, 1300);
    return it;
  }
  // Up to where it gets it there, without stopping for long, and then what it had in mind.
  async function puts(g, q) {
    const { me, b } = q, o = q.foe, W = F.war, asked = kit.due('blastjump'), high = !asked && upThere(q), t0 = clockNow(), inHand = kit.live = { kind: 'in hand', by: q }, at = () => (me.x - bedAt(o)) * o.dir / o.s, near = () => high || (at() <= half + 24 && ground.feet(me) < (BLOCK + 2) * o.s);
    let it = null;
    if (asked || kit.due('dynamite')) kit.stars(q);
    putting = { by: q, seen: Infinity, told: false, stops: !asked && !kit.due('dynamite') && !chance(RULES.lets) };
    let held = Infinity;
    // (Until it is close, nobody sees what it is up to.)
    const inHandNow = () => { if (held === Infinity && (near() || at() < half + 18 + OUT_BY)) { held = clockNow(); if (putting) putting.seen = held + rand(...SEES); feet.grabs(q, STICK); } return clockNow() - held > HOLDS; };
    try {
      inHandNow();
      if (!near()) await feet.runs(g, q, () => bedAt(o) + o.dir * (half + 18) * o.s, { until: () => inHandNow() || near() || F.war !== W || D.stop || kit.star !== q && inWay(q), ms: 2400, fast: 1.1 });
      if (!near() || F.war !== W || kit.live !== inHand || F.decided()) return;
      const place = high ? step(o) : foot(o);
      feet.face(me, spot({ on: o, place }));
      await animate(PUTS, g, t => {
        const e = Math.sin(Math.PI * Math.min(1, 1.1 * t));
        feet.aims(q, lerp(0.8, 1.75, e), lerp(0.75, 1.6, e));
        if (!it && t > 0.7 && kit.live === inHand && !F.decided()) { it = tosses(q, o, place); putting = null; q.hand = null; }
        if (it) b.go = o.dir * SPEED;
      });
      if (!it) return;
      feet.grabs(q, 'sword');
      const plan = asked || !kit.only && q.f.hp > 1 && !high && chance(RULES.rides) ? 'jump' : plansOf(it, q);
      it.plans.set(q, plan);
      // (At the other one: what comes next then is one of its cuts, playerbedmoves.js.)
      if (plan === 'stays') q.next = 0; else if (plan === 'jump') await jumpsWith(g, q, it); else if (plan !== 'hides' || !await hides(g, q, it)) {
        it.plans.set(q, 'out');
        await drifts(g, q, it);
      }
    } finally {
      if (!it && (q.hitAt >= t0 || q.hop)) tell('put off', q);
      // (It didn't get there: first of all it has it out with whoever or whatever is in its way.)
      if (!it) q.putAt = clockNow() + (asked || kit.due('dynamite') ? 300 : 1300);
      // (Somebody wants to see it ride on that, and it hasn't: once more.)
      if (it && kit.due('blastjump')) { q.has.dynamite ||= 1; if (F.war?.by === q) F.war.dynamite = true; }
      putting = kit.star = null;
      if (kit.live === inHand) kit.live = null;
      b.go = 0; feet.grabs(q, 'sword');
      if (kit.blastRider === q) kit.blastRider = null;
    }
  }
  const inWay = q => sword.up(q.foe) && Math.abs(q.foe.me.x - q.me.x) < 22 * env.S && (q.foe.me.x - q.me.x) * (bedAt(q.foe) - q.foe.me.x) > 0;

  // ---------- until it goes off ----------
  // Out, and in again, never still: so that it is `inner` of its pixels from it as it goes off (before: so many ms early). True: it has gone off. (As soon as the other one is there it has that to see to.)
  async function drifts(g, q, it, { inner = SAFE, before = 0, stays = false } = {}) {
    const { me, b } = q, { dir } = it.on, U = env.S, last = () => left(it) < before;
    let hops = 1;
    try {
      while (kit.live === it && !D.stop) {
        const far = (me.x - spot(it).x) * dir / U, rest = Math.max(0, left(it) - before), want = inner + (stays ? NEAR * Math.abs(Math.sin(Math.PI * rest / SWINGS)) : Math.min(OUT, SPEED * 0.8 * rest / 1000)), off = want - far;
        if (!stays && far > SAFE - 4 && sword.up(q.foe) && Math.abs(q.foe.me.x - me.x) < 32 * U) return false;
        const go = Math.abs(off) < 1 && !last() ? 0 : off;
        if (stays) feet.face(me, spot(it)); else if (Math.abs(go) > 3) feet.face(me, { x: me.x + 99 * Math.sign(go) * dir });
        b.go = dir * Math.sign(go) * SPEED * 1.1 * clamp(Math.abs(go) / 5, 0, 1);
        const high = b.air || !go ? 0 : feet.rise(q, dir * Math.sign(go), 4);
        if (high && feet.canHop(high)) feet.jumps(q); else if (high) b.go = 0;
        // (Out there it turns round in a hop.)
        if (!b.air && hops && left(it) > 450 && (off < 6 || high)) { hops--; feet.jumps(q, { blocks: 0.6 }); }
        if (stays && last() && !b.air) feet.jumps(q, { blocks: 0.45 });
        await tick(g);
      }
      return kit.live !== it;
    } finally { b.go = 0; }
  }
  // Right beside it, and up in the last moment: it sends it up on the cover, or over it.
  async function jumpsWith(g, q, it) {
    kit.blastRider = q;
    await drifts(g, q, it, { inner: FOOT, before: 150, stays: true });
    // Count the landing while both feet are on it. A shove during
    // the crouch afterwards mustn't buy another bundle.
    if (q.b.flung) await kit.rides(g, q, () => {
      kit.blastRider = null;
      tell('rode the blast', q, { on: kit.isOn(q) });
      kit.done('blastjump');
      if (F.war?.by === q) F.war.c = raid.quicker(q);
    });
  }
  // A block in between, and down behind that; a look over it now and then. False: it has none there.
  async function hides(g, q, it) {
    const { me } = q, s = me.s, { dir } = it.on, x = () => bedAt(it.on) + dir * ((half + BLOCK + 1.4) * s + wide(me));
    // (That goes right beside the cover: no slit is left in between.)
    if (!await feet.runs(g, q, x, { near: 0.8, ms: 700, fast: 1.2, climbs: false, until: () => kit.live !== it }) || q.b.air) return false;
    feet.face(me, spot(it));
    const at = bedAt(it.on) + dir * half * s - (dir > 0 ? 0 : BLOCK * s);
    if (!raid.clear(q.foe, at, s) || !raid.open(at, s)) return false;
    feet.grabs(q, { block: 'wool' });
    const own = raid.builds(q, at, 1);
    try {
      await animate(100, g, t => { const e = Math.sin(Math.PI * t); feet.aims(q, lerp(0.8, 1.6, e), 1.4); if (t > 0.45 && !own.list[0].since && raid.clear(q.foe, at, s)) own.puts(own.list[0]); });
      if (!own.list[0].since) return false;
      feet.grabs(q, 'sword');
      tell('hides', q);
      let was = -1;
      while (kit.live === it && !D.stop && !own.gone() && !(sword.up(q.foe) && Math.abs(q.foe.me.x - me.x) < 26 * env.S)) {
        const down = left(it) < 380 ? 4 : Math.floor(left(it) / 190) % 2 ? 3 : 1;
        if (down !== was) press(me, was = down);
        me.pose.eyes = left(it) < 380 ? 'closed' : dir > 0 ? 'left' : 'right';
        await tick(g);
      }
      return true;
    } finally {
      // The builder can be interrupted and the fuse can pause. Let
      // the bang itself release any shelter still standing then.
      if (kit.live === it) it.shelters.push(own);
      else own.until = clockNow() + 200;
      raid.leaves(q, own);
      me.pose.eyes = 'center';
      setShape(me, 'side', 'side', me.face);
    }
  }
  // Up on its own cover nothing happens to it: in small hops on the far side of that, its eyes on it, and right there when it has gone off. And there it makes room
  // for whoever comes flying up to it, until that one has come down, on its head or beside it.
  function upOn(q) {
    const it = mineIs(), o = q.foe, { me } = q;
    if (ground.feet(me) < (room + 1) * BLOCK * q.s - 1 || Math.abs(me.x - bedAt(q)) > 1.1 * BLOCK * q.s) return false;
    if ((kit.blastRider === o || kit.rider === o && o.b.flung) && !o.b.slips) return true;
    return !!it?.down && it.on === q && !it.high && it.plans.get(q) === 'up' && !(sword.up(o) && ground.feet(o.me) > 12 * q.s && Math.abs(o.me.x - me.x) < 30 * env.S);
  }
  async function keepsUp(g, q) {
    const { me, b } = q;
    try {
      while (!D.stop && upOn(q)) {
        const it = mineIs(), back = kit.blastRider === q.foe, off = bedAt(q) - q.dir * (back ? 7 : 0.5 * BLOCK) * q.s - me.x;
        feet.face(me, { x: me.x + 99 * q.dir });
        b.go = Math.abs(off) < 0.6 * q.s ? 0 : Math.sign(off) * SPEED * 0.4;
        // Usually the bed centre is as far back as one can go.
        if (!b.air) {
          feet.jumps(q, { blocks: 0.3, vx: b.go });
          if (back) b.offTop = -q.dir;
        }
        if (it) me.pose.eyes = 'down';
        await tick(g);
      }
      b.go = 0;
      await feet.lands(g, q);
    } finally { b.go = 0; if (me.pose.eyes === 'down') me.pose.eyes = 'center'; }
  }
  // Out of there, as it has it in mind; as fast as it can, where that comes to nothing.
  async function getsOut(g, q) {
    const it = mineIs(), how = it?.plans.get(q);
    if (!it) return;
    if (how === 'hides' && left(it) > 500 && await hides(g, q, it)) return;
    if (how === 'up' && await feet.runs(g, q, () => bedAt(q) + q.dir * BLOCK / 2 * q.s, { fast: 1.15, near: 3, ms: left(it), until: () => kit.live !== it || sheltered(it, q.me) }) || kit.live !== it || sheltered(it, q.me)) return;
    if (how !== 'stays') it.plans.set(q, 'out');
    const far = SAFE + 3 + (it.plans.get(q.foe) === 'out' ? FURTHER : 0);
    await feet.runs(g, q, () => spot(it).x + it.on.dir * far * env.S, { fast: 1.25, near: 3, ms: 900, until: () => kit.live !== it || air(it, q.me) > THROWS + 0.2 });
  }

  // ---------- off it goes ----------
  function goesOff(it, now) {
    const { on: o, by } = it, { x, y } = spot(it), s = o.s, mid = y - BLOCK / 2 * s;
    // (All of it from how it stood the moment before.)
    const about = F.pair.map(q => ({ q, far: air(it, q.me), safe: sheltered(it, q.me) })), own = [...F.own].flatMap(own => own.list.filter(b => b.there && Math.hypot(own.x() + BLOCK / 2 * own.s - x, (base.geom()?.y ?? 0) - (b.up + 0.5) * BLOCK * own.s - mid) < WOOL * BLOCK * s).map(b => [own, b]));
    kit.live = null;
    kit.drops(it.prop);
    for (const wall of it.shelters) wall.until = now + 200;
    const gone = o.cover.blast(it.place, now);
    for (const [wall, b] of own) wall.loses(b, now);
    kit.bursts(x, mid, s, 20);
    kit.smokes(x, y, s, 15, 34);
    F.lookAt(x, mid, 900);
    // (Whoever rides on it goes first. The other one comes off its feet under that, a moment later and not as high: they would be in each other's way.)
    const hit = [], rides = about.some(({ q, far }) => kit.blastRider === q && far < RIDES && q.state === 'up' && kit.flings(q, bedAt(o) + (o.dir > 0 ? 0.5 : -0.5) * BLOCK * o.s, 17));
    for (const { q, far, safe } of about) {
      const { me } = q, way = Math.sign(me.x - x) || o.dir, k = 1 - far / THROWS;
      if (rides && kit.blastRider === q || safe || far > THROWS) continue;
      const n = far <= TWICE ? 2 : far <= ONCE ? 1 : 0, low = me.y - me.jump;
      if (kit.hurts(q, n, { x: me.x - way * 3 * me.s, y: low - 6 * me.s }, 'blast', [way * (52 + 62 * k), (72 + 74 * k) * (ground.feet(me) > BLOCK * s ? 0.75 : 1) * (rides ? 0.8 : 1)], { own: q === by, last: q === by, turns: n ? way : 0, still: rides ? 130 : 30 })) hit.push([q.me.design.id, n]);
    }
    tell('blast', by, { gone: gone.length, hit, kind: o.cover.kind, planned: it.plans.get(by) === 'jump', launched: rides });
    kit.done('dynamite');
    if (F.war?.by === by) F.war.c = raid.quicker(by);
  }
  // Whatever somebody was at, it has something better to do now.
  function sees(q) { if (q.state !== 'up' || feet.falls(q) || q.cutting) return; mark(q.me, BANG); if (q.f.act) q.f.act.cut = true; }
  function frame(now, dt) {
    const it = mineIs();
    if (putting && !putting.told && putting.stops && now >= putting.seen) { putting.told = true; if (sword.up(putting.by.foe)) sees(putting.by.foe); }
    if (!it || now < F.breath) return;
    if (!it.down) {
      it.goes += dt * 1000;
      if (it.goes >= TOSS) { it.down = true; dust(it.by.me, () => spot(it), 0, 4); }
      return;
    }
    it.burnt += dt * 1000;
    it.beat += dt * lerp(9, 52, (it.burnt / CORD) ** 2);
    const o = it.by.foe;
    if (!it.plans.has(o) && now >= it.seen.get(o) && sword.up(o)) { it.plans.set(o, plansOf(it, o)); if (it.plans.get(o) === 'stays') o.next = 0; }
    if (!it.told && it.plans.has(o) && now >= it.seen.get(o) && air(it, o.me) < THROWS + 0.15 && !sheltered(it, o.me)) { it.told = true; sees(o); }
    if (it.burnt >= CORD) goesOff(it, now);
  }

  return {
    frame,
    wars(W) { W.dynamite = W.by.has.dynamite > 0 && (kit.only ? kit.asked('dynamite') || kit.due('blastjump') : worth(W.by) && chance(RULES.puts)); },
    // Whoever sees in time that some is about to be put down, or stays at the other one as it burns.
    wants(q) { const it = mineIs(), now = clockNow(); return !!putting && putting.by === q.foe && putting.stops && now >= putting.seen || !!it?.down && it.plans.get(q) === 'stays' && left(it) > STAYS; },
    calm() { const it = mineIs(); putting = null; if (it) { const { x, y } = spot(it); kit.drops(it.prop); kit.smokes(x, y, it.on.s, 4, 8); } },
    rows: [
      // A bundle in plain view on the run in. Get above the blast.
      ['scrambles up', (q, k) => putting?.by === k.o && kit.star === k.o && k.mine > 1 && k.bed ? Infinity : 0,
        (g, q) => feet.runs(g, q, () => bedAt(q) + q.dir * 4 * q.s, { ms: 950, fast: 1.15, until: () => !putting })],
      ['risks the fuse', (q, k) => k.o.plan === 'blast' && !k.bed && k.hits === 1 && !kit.live && !kit.rider && k.there && !k.walled ? Infinity : 0, risks],
      ['stays up there', q => (!upOn(q) || feet.falls(q) ? 0 : kit.blastRider === q.foe ? Infinity : 350), keepsUp],
      ['gets out of there', (q, k) => (danger(q, k.now) && !feet.falls(q) ? 400 : 0), getsOut],
      ['puts dynamite there', (q, k) => { const due = kit.due('dynamite') || kit.due('blastjump'); return (k.now > q.putAt || !k.there) && k.raids && k.theirBed && F.war.dynamite && q.has.dynamite && !kit.live && !kit.rider && k.now >= F.breath && (due || k.goal < 10) && (due || !inWay(q)) && !k.walled && (due || !(k.there && k.now < F.war.sword)) ? (due ? Infinity : 500) : 0; }, puts],
      ['waits for the bang', (q, k) => (mineIs()?.by === q && !k.there ? 350 : 0), (g, q) => { const it = mineIs(); return it ? drifts(g, q, it) : null; }],
    ],
  };
}
