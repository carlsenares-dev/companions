// A duel of two player skins with two beds. Each has its own at its end of what they stand on, under a cover of blocks that it builds in front of everybody,
// each of another kind. Whoever is beaten with a bed comes back once more: it is a small light that goes home, and it forms above its
// cover. So the other one has that long to get at the bed.
//
// It is a duel as any other (engine/fights.js) as far as its end, whoever watches and all that can come in between go. What they do in it is their own
// (turn): how they get about is in playerbedfeet.js, the sword in playerbedsword.js, what each chooses to do and what that is in playerbedmoves.js, what else they have
// with them in playerbedkit.js, coming back and the end in playerbedend.js. What is here: that there is room, the building, the clock, who is what just now, and that nothing is left of it, however it ends.
// The covers are playercover.js, what they are to somebody who stands on them or runs into them playerground.js, all it looks like playerbaseparts.js.
//
// In one frame everything comes in this order: the clock, what is worked on, the bed, blows, who is beaten, who is back. The bed at the blow decides the return.
// Losing it on the way home leaves one last life.
//
// Not an ability itself: playerfight.js decides which duels are like this.

import { bystander } from '../records.js';
import { clockNow } from '../clock.js';
import { Cancelled, env, clamp, hash, lerp, rand, animate, stoppable, tick, wait, easeOut } from '../core.js';
import { resetPose, setShape, spotScale } from '../companion.js';
import { ceiling } from '../world.js';
import { baseOf, travelTo } from '../travel.js';
import { props } from '../stage.js';
import { ownColor } from './playerblocks.js';
import { clothsFor } from './playerbedparts.js';
import { COVERED, asksAway, boxOf, inTheWay, placeFor } from './playerbedroom.js';
import { BLOCK, COVERS } from './playercover.js';
import { drawLongBed } from './playerbaseparts.js';
import { dust } from './playerbox.js';
import { makeEnds } from './playerbedend.js';
import { READY, makeFeet } from './playerbedfeet.js';
import { makeGround } from './playerground.js';
import { makeMoves } from './playerbedmoves.js';
import { press } from './playersewing.js';

// How it goes; a count can try others (tools/fights/beds.mjs). ms where nothing else is said.
//   hits     how many each can take, and again when it is back
// With the sword:
//   rows     how often a cut stays alone, and how often a second one follows; else there are three
//   rest     so long after its cuts one keeps away before it goes for the other one again; revenge: and so long whoever was hit
//   wary     how often one hops back out of a cut it sees coming, how often at the other one's bed, and how often in the beginning (early)
// At a bed:
//   first    from the first bow until one goes for the other one's bed without having beaten it before; second: from one bed's end to that
//   dares    how often one goes on at it although the other one is right there
//   tries    so many times one is thrown out on the same way in before it takes the other one
//   sees     so long whoever has just come back takes until its first cut; again: and until the next one after one that went past
//   tires    all of that is quicker up to the one time from the first bow on, and slower from the other on
//   safe     and that much slower once the other one has no bed any more
//   alone    how often it is one cut alone, not two, that is to throw the other one out; harder: so much further that sends it
//   fills    blocks that each has for mending
//   rush     how often one goes straight for the other one's bed as soon as they fight, past the other one
//   breath   that everything stands still when a bed goes; hands: and so long from then on whoever has broken it keeps its sword down, if its own stands
// The clock, from the first bow on:
//   early    until then they are careful
//   hurry    from then on they press: whoever is beaten needs longer, tools are quicker, nothing is mended
//   last     nobody hits any more: a bed that still stands wins, else whoever has more hits left
//   back     from the blow until it stands on its cover again, and that once they press
// What they have with them (playerbedkit.js):
//   has      how often both dynamite and fire balls are about, only dynamite, and only fire balls; else neither is
//   puts     how often whoever goes for a bed begins with dynamite, if it has some; throws: and with a fire ball, where it takes no dynamite
//   lets     how often the other one doesn't see it in time that dynamite is about to be put down; else it goes for whoever does it, and a hit puts that off
//   rides    how often one jumps with the dynamite it has put down; late: how often the other one sees late that a cord burns
//   leaps    how often one of the two is to leap with a fire ball, where there are some
//   answers  how often one hops over a fire ball, knocks it back, and has a block in its way; else it is hit
// For whoever wants to see one thing of it: kinds, of what the two covers are (COVERS in playercover.js), ends, how it may end (ENDS), and brings, which of these
// there are, for certain and in the first half of it, and nothing else: 'dynamite', 'blastjump' (one jumps with it), 'fireball', 'jump' (the leap with
// one), 'speed', 'leap' (drink), 'unseen', 'fruit', 'bow', 'rod', 'fall' or 'save' (a window with space below).
// supplies: share that bring a drink or fruit. shots: share with bow or rod. The two draws overlap where both are needed.
// null: as it comes. Read once, as a duel begins.
export const RULES = {
  hits: 3,
  rows: [0.5, 0.35], rest: [1500, 3200], revenge: [900, 2000], wary: [0.75, 0.5, 0.9],
  first: [12000, 14000], second: [500, 2000], dares: 0.85, tries: 2, sees: [500, 900], again: 500, tires: [12000, 22000], safe: 1.6, alone: 0.75, harder: 1.4, fills: 2, rush: 0.25, breath: 600, hands: 1800,
  early: 12500, hurry: 40000, last: 55000, back: [2400, 3400],
  has: [0.82, 0.09, 0.09], puts: 0.85, throws: 0.66, lets: 0.33, rides: 0.16, late: 0.2, leaps: 0.42, answers: [0.24, 0.36, 0.12],
  // Only a runner with a bed can try the catch. Final falls count too.
  supplies: 0.64, shots: 0.48, falls: 0.36, saves: 0.5,
  kinds: null, ends: null, brings: null,
};
export const ENDS = ['row', 'top', 'run', 'caught', 'blast', 'ball', 'arrow', 'edge'];     // cuts in a row, down off a cover, caught as it runs away, or at the other one's bed; dynamite, a fire ball
let ended = null;                // (how the last one here ended)
const BEAT = 62;                 // ms from one block to the next as they build
const ASKS = 500;                // ms between two looks at who else is in the way

// ---------- the duel ----------
// Gives what each of the two does in the place of its bow (next: the bow, and what else comes with it, engine/abilities/playerplaces.js). It is
// settled then, for both of them, whether there is room: else it is a duel like any other, and without(g, foe, next) is what they do.
export function bedfight(D, without, asked) {
  const here = new Set();
  let place, ok = null, by = 0, all = null, t0 = 0;
  return async (g, foe, next) => {
    here.add(g.me);
    while (here.size < 2) await tick(g);
    if (place === undefined) {
      place = (D.support?.step && placeFor(D, COVERED, asked)) || null;
      if (place && asksAway(D, place) === false) place = null;
      t0 = clockNow(); by = t0 + 2600;
    }
    if (!place) { await without(g, foe, next); return; }
    await next(g, foe);
    while (ok === null) {
      if (!inTheWay(D, place)) ok = true; else if (clockNow() > by) ok = false; else await tick(g);
    }
    if (!ok) { await without(g, foe, null); return; }                  // (they have bowed)
    all ??= begin(D, place, t0);
    await all.builds(g);
  };
}
// Whether these two would have room for it, somewhere, if they were asked now.
bedfight.fits = (a, b) => !!a.anchor && !!b.anchor && !!placeFor({ fighters: [a, b] }, COVERED, true);

function begin(D, place, t0) {
  const { base, size: { room } } = place, its = D.parts.beds, given = { area: D.area, ledges: D.ledges, apart: D.apart }, half = (1 + room) * BLOCK;
  let started = false, over = false, since = null, asked = t0, eyed = null, last = clockNow();

  // ----- each of the two -----
  //   state     'up', 'out' from the blow that beat it until it stands again, or 'down' when that was the last of it        since    ... since then
  //   b         how its body moves (playerbedfeet.js)      hand, arm    what is in its hand, and how it holds it
  //   next      until then it keeps away                   row          so many cuts it has landed one after the other
  const pair = place.sides.map(({ me, dir, at, s }) => ({ me, dir, at, s, f: D.f.get(me), foe: null, cover: null, state: 'up', since: 0, hand: null, held: null, hop: 0, cutting: false, arm: READY, next: 0, ready: 0, safeUntil: 0, built: 0, row: 0, last: null, fills: RULES.fills, knows: false, dares: null, dared: 0, raiding: false, allIn: 0, plan: null, planned: 0, stepped: 0, stopped: 0, stuck: 0, flees: false, fled: 0, high: false })), [left, right] = pair, of = me => (me === left.me ? left : right);
  left.foe = right; right.foe = left;
  // (Blankets and wool that tell from afar whose is whose.)
  clothsFor(left.me, right.me).forEach(({ of: part }, i) => { pair[i].cloth = part === 'white' ? '#F6F0E6' : part === 'dark' ? '#474C63' : ownColor(pair[i].me, part); });
  // (Of two kinds, from the duel's own numbers.)
  const drawn = n => hash(...pair.map(q => Math.floor(q.f.sway * 1e6)), n), allowed = RULES.ends?.filter(how => ENDS.includes(how)), ways = allowed?.length ? allowed : null;
  const dice = Math.floor(drawn(7) * 20), kinds = RULES.kinds ? [...RULES.kinds] : [COVERS[dice % 5], COVERS[(dice + 1 + Math.floor(dice / 5)) % 5]];
  for (const { me, f } of pair) {
    Object.assign(f, { ultra: null, stands: false, hp: RULES.hits, max: RULES.hits, kit: { ...f.kit, may: () => false, guards: () => false } });
    me.rotAround = 'feet';
  }

  const bedAt = q => (base.geom()?.x1 ?? 0) + q.at, stands = q => !!q.cover?.bed;
  const ground = D.ground = makeGround(D, base), { apart } = D, feet = makeFeet(D, ground, pair, bedAt);
  const tell = (what, q, more) => D.beds.told.push({ t: clockNow() - t0, what, who: q?.me.design.id, ...more });
  // war: whose bed it is about now, { by, on, c (which way in: playerbedraid.js), tries, screen, wall }; null: nobody's. own: what they have put up besides their covers.
  const F = { war: null, own: new Set(), breath: 0, lost: null, kinds, drawn, place, since: () => clockNow() - t0, decided: () => decided(), D, base, ground, feet, pair, of, room, half, bedAt, stands, tell, RULES, counts: () => { judges(clockNow()); return D.live() && !D.stop; }, early: () => clockNow() - t0 < RULES.early, late: now => now - t0 > RULES.hurry, slower: () => { const [from, to] = RULES.tires; return (gone === 1 ? RULES.safe : 1) * lerp(0.4, 2.4, clamp((clockNow() - t0 - from) / (to - from), 0, 1)); }, keen: q => (F.war?.by === q ? 0.4 : F.late(clockNow()) ? 0.5 : gone ? 0.65 : 1), isBack, lookAt };
  Object.assign(F, makeEnds(F));
  const moves = makeMoves(F);
  D.ledges = () => [base];
  D.beds = { sides: pair, place, told: [], ground, own: F.own, war: () => F.war, live: () => F.kit.live, hurts: F.kit.hurts, breaks: F.breaks, kit: F.kit, moves };

  function lookAt(x, y, ms = 1100) { eyed = { x, y, until: clockNow() + ms }; }

  // ----- the beginning -----
  // At its end, the bed down, and round it one block after the other: the inner layer, the outer one, the front of it last, from on top. And a look at each other.
  async function builds(g) {
    const { me } = g, q = of(me), { b } = q, i = pair.indexOf(q), near = q.dir > 0 ? 1 : 0, side = () => bedAt(q) + q.dir * (half + 7) * q.s;
    if (baseOf(me.anchor).id !== base.id) await travelTo({ ledge: base, dx: side() - base.geom().x1, rest: 'stand' }, g);
    b.on = true;
    feet.takesUp(q);
    for (let k = 0; k < 4 && !await feet.runs(g, q, side, { fast: 1.5, ms: 1400 });) k++;
    feet.face(me, { x: me.x - 99 * q.dir });
    q.cover = ground.raises(me, { at: q.at, dir: q.dir, kind: kinds[i], room, cloth: q.cloth, bed: bedOf(q), changed: (how, blocks, now) => changes(q, how, blocks, now) });
    q.bedSince = clockNow();
    dust(me, () => ({ x: bedAt(q), y: me.y }), 0, 6);
    await swings(g, q, 160);
    // Both quilts in sight together before either starts piling up blocks.
    while (!q.foe.bedSince) await tick(g);
    const laid = Math.max(q.bedSince, q.foe.bedSince);
    while (clockNow() - laid < 820) {
      const t = (clockNow() - laid) / 820;
      feet.aims(q, 0.8 + 0.65 * Math.sin(Math.PI * t), 0.5);
      if (t > 0.55) q.hand = { block: q.cover.beats[0][0].of };
      await tick(g);
    }
    const { cover } = q, { beats } = cover, onTop = beats.findIndex(([x]) => x.layer > 1 && x.up === room);
    // On the small cover wait for the outer step, leaving the bed clear for the inner roof.
    const climb = room === 1 ? beats.findIndex(([x]) => x.at === near + q.dir && !x.near) + 1 : Math.max(0, onTop - 9);
    let done = 0;
    const legs = (async () => {
      while (done < climb) await tick(g);
      await feet.runs(g, q, () => bedAt(q) + (near - 0.5) * BLOCK * q.s, { ms: 2600 });
      // (Up in the air, for the block that comes under its own feet.)
      while (!cover.block(near, room, 0).there && done < beats.length) { if (!b.air) feet.jumps(q); await tick(g); }
      await feet.lands(g, q);
    })();
    legs.catch(() => {});
    for (const beat of beats) {
      q.hand = { block: beat.at(-1).of };
      const t = clockNow();
      // (Whoever stands where it goes is on its way out of there. It isn't waited for without end.)
      for (const it of beat) while (!cover.put(it, clockNow()) && clockNow() - t < 1200) await tick(g);
      done++;
      feet.face(me, { x: ground.feet(me) > BLOCK * q.s ? me.x + 99 * q.dir * (beat[0].at === near ? 1 : -1) : me.x - 99 * q.dir });
      if (!b.air && done % 3 === 0) press(me, 2);
      await swings(g, q, BEAT);
    }
    // (All of them are up: it has its sword again on its way to where it will stand.)
    feet.grabs(q, 'sword');
    await legs;
    tell('built', q, { kind: cover.kind });
    // Down in front of it, and a look at the other one.
    await feet.runs(g, q, () => side() + q.dir * 3 * q.s, { ms: 1500 });
    await feet.lands(g, q);
    feet.face(me, q.foe.me);
    feet.aims(q, ...READY);
    await wait(120, g);
  }
  // Its arm goes out with what is in it, and back.
  const swings = (g, q, ms) => animate(ms, g, t => { const e = Math.sin(Math.PI * Math.min(1, 1.15 * t)); feet.aims(q, lerp(0.7, 1.75, e), lerp(0.3, 1.3, e)); });
  // Its bed, that pops up as it is put down; and what is left of it.
  const bedOf = q => (who, x, y, s, how) => {
    if (!q.cover?.bed) return;
    const t = clamp((clockNow() - q.bedSince) / 170, 0, 1), left = q.packs?.shrinks() ?? 1, size = (0.4 + 0.6 * easeOut(t) + 0.25 * Math.sin(Math.PI * t)) * left, { ctx } = env;
    if (!left) return;
    if (t === 1 && left === 1) { drawLongBed(who, x, y, s, how); return; }
    ctx.save(); ctx.translate(x, y); ctx.scale(size, size); ctx.translate(-x, -y);
    try { drawLongBed(who, x, y, s, how); } finally { ctx.restore(); }
  };
  function changes(q, how, blocks) { for (const b of blocks) b.went = how; if (how !== 'put') tell(how, q, { of: blocks[0]?.of }); }

  // ----- whose go it is -----
  function turn(me) {
    const q = of(me);
    if (over) return null;
    if (!started) { started = true; D.endAt = t0 + RULES.last + 5000; pair[dice % 2].next = clockNow() + lerp(...RULES.revenge, 0.6); }
    return ['plays', g => plays(g, q), true];
  }
  const decided = () => D.stop || pair.some(q => q.f.hp <= 0 || q.state === 'down');
  // One move after the other. The duel only gets it back when all is decided, and it stands.
  async function plays(g, q) {
    const { f } = q;
    do {
      const it = q.state === 'out' ? { name: 'goes to its bed', does: F.comesBack } : moves.chooses(q), at = clockNow(), act = Object.assign(stoppable(g, () => act.cut), { cut: false });
      Object.assign(f, { act, doing: it.name });
      try { await it.does(act, q); } catch (e) { if (!(e instanceof Cancelled) || !act.cut) throw e; }
      if (act.cut) tidies(q);
      if (clockNow() === at) await tick(g);
    } while (D.live() && f.hp > 0 && q.state !== 'down' && !decided() && !others(q.me));
    // (From where it sits down on it is the duel's body: the feet here have nothing to do with it any more.)
    if (q.state === 'down') { await F.tumbles(g, q); feet.upright(q); q.b.on = false; } else if (q.state === 'out') { if (D.live() && decided()) F.staysAway(q); } else if (f.hp > 0 && q.b.on) { await feet.lands(g, q); await F.comesOff(g, q); }
    f.act = null;
  }
  // (Something else it has with it that can't wait: the duel asks for that then.)
  const others = me => Object.values(D.parts).some(part => part && part !== its && part.must?.(me));
  function tidies(q) {
    const { me } = q, { legs, stride } = me.pose;
    resetPose(me);
    Object.assign(me.pose, { legs, stride });
    Object.assign(me, { sink: 0, chute: 0 });
    Object.assign(q.b, { go: 0, lean: 0 });
    feet.aims(q, ...READY);
  }

  // ----- beaten, and back -----
  // Whether it comes back after this blow. (All that is said of it here holds from this moment on: nothing hits it.)
  function saves(me, S) {
    const q = of(me), { f } = q;
    if (over || !S || q.state !== 'up') return q.state === 'out';
    if (!stands(q)) {
      down(q);
      // Finish the stroke that landed. A run, a feint or building another
      // step has no target now. Let the winner come straight down as well.
      const o = q.foe;
      if (o.f.act && o.state === 'up' && !o.cutting && !F.kit.live) o.f.act.cut = true;
      return false;
    }
    Object.assign(f, { hp: RULES.hits + (S.power ?? 1), dodging: true });
    Object.assign(q, { state: 'out', since: clockNow() });
    S.freeze(); S.die();
    q.foe.failed = null;
    tell('out', q);
    return true;
  }
  function isBack(q) {
    // A quarter second to get its footing, even on its last life.
    const now = clockNow();
    Object.assign(q, { state: 'up', next: 0, safeUntil: now + 250, ready: now + rand(...RULES.sees) * F.slower() });
    Object.assign(q.f, { dodging: false, hurt: null });
    q.defend = q.foe.raiding && ground.feet(q.me) - ground.feet(q.foe.me) > 7 * q.s;
    tell('back', q, { lastLife: !stands(q) });
  }
  // That was the last of it. (Both of them in one exchange: nobody has won.)
  function down(q) {
    if (F.breath > clockNow()) {
      for (const side of pair) if (side.b.still === F.breath) side.b.still = 0;
      F.breath = 0;
    }
    Object.assign(q, { state: 'down', since: clockNow() });
    D.settled = q.foe.state === 'down' ? { draw: true } : { ko: true, winner: q.foe.me };
    tell('beaten', q);
  }
  F.requested = ways?.length === 1 ? ways[0] : null;
  F.before = () => (ways ? null : ended);
  F.left = () => ways ?? ENDS.filter(how => how !== ended);
  // How it ended, for the next one: not the same way twice running.
  F.ends = (how, q) => { if (F.how) return; F.how = how; if (ENDS.includes(how)) ended = how; tell('ends', q, { how }); };
  // Time is up: a bed that still stands counts first, and then the hits.
  function timeUp() {
    const worth = q => (stands(q) ? 100 : 0) + q.f.hp, [a, b] = pair.map(worth);
    D.stop = true;
    D.settled = a === b ? { draw: true } : { winner: (a > b ? left : right).me };
    F.ends('time', a > b ? left : b > a ? right : null);
  }

  // ----- whose bed it is about -----
  // One at a time. Whoever has beaten the other one goes for its bed; and when nobody has by then, one of them goes all the same. It ends when that bed has gone, or
  // whoever is at it is beaten. Thrown out twice on one way in, it takes the other one.
  let next = t0 + lerp(...RULES.first, hash(dice, 3, 1)), gone = 0;
  // (Now and then one doesn't wait for that, or for having beaten anybody. Not where somebody wants to see something else.)
  let rushes = !RULES.brings?.length && drawn(41) < RULES.rush ? pair[drawn(42) < 0.5 ? 0 : 1] : null;
  const rushAt = t0 + lerp(5500, 8000, drawn(43));
  function sees(now) {
    const W = F.war;
    if (W && (!stands(W.on) || W.by.state !== 'up')) { F.war = null; tell('has tried', W.by, { done: !stands(W.on), hits: W.hp, way: W.c0 === null ? 'side' : 'top', kind: W.on.cover.kind, ms: now - W.t, left: F.raid.work(W.on, W.c) }); }
    for (const q of pair) if (q.cover && !stands(q) && !q.lost) { q.lost = true; gone++; next = now + lerp(...RULES.second, Math.random()); }
    if (F.war || decided()) return;
    const opening = F.kit.opening(), goes = opening ?? F.kit.rush?.() ?? (rushes && now > rushAt && rushes.state === 'up' && rushes.foe.state === 'up' && stands(rushes.foe) ? rushes : null), likes = q => (q.foe.state === 'out' ? 100 : now > next ? 1 + q.f.hp : 0);
    const [a, b] = [left, right].map(q => (stands(q.foe) && q.state === 'up' && likes(q) ? likes(q) + F.kit.eager(q) + Math.random() : 0));
    if (!goes && Math.max(a, b) < 1) return;
    const by = goes ?? (a > b ? left : right), c = goes ? null : F.raid.plans(by);
    if (goes) { rushes = null; tell('rush', by); }
    F.war = { by, on: by.foe, c, c0: c, t: now, hp: by.f.hp, how: by.foe.state, tries: 0, wall: null, screen: false, told: false, over: false, rush: !!goes, sword: 0 };
    F.kit.wars(F.war);
    if (opening && by.f.act && !by.cutting) by.f.act.cut = true;
    if (by.has.food === 'speed' && by.foe.state === 'out' && !F.kit.live && by.f.act && !by.cutting && !feet.falls(by)) by.f.act.cut = true;
  }
  // One that is thrown out of there.
  F.thrownOut = q => {
    const W = F.war;
    if (W?.by !== q || !q.raiding) return;
    W.tries++; W.told = W.rush = false;
    tell('interrupted', q, { hard: !!W.hard });
    // (And first of all it wants to have it out with whoever is in its way.)
    if (W.tries % RULES.tries === 0) { W.c = F.raid.plans(q, W.c); W.sword = clockNow() + 1500; }
  };

  // ----- every frame -----
  // Once everybody has said where they want to go, and before they are kept out of each other and out of what is there.
  D.apart = now => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    judges(now);
    if (D.live() && !over) for (const q of pair) feet.frame(q, now, dt);
    apart(now);
    if (D.live() && !over) for (const q of pair) {
      if (q.cutting?.winding) feet.facesFoe(q);
      feet.guards(q, now, dt);
    }
    // (Whoever watches looks there for a moment, unless it has just been startled.)
    if (eyed && now < eyed.until && D.live() && !over) for (const o of D.watchers) {
      if (bystander(o, 'look') && o.pose.eyes !== 'wide') o.pose.eyes = eyed.x < o.x - 8 * o.s ? 'left' : eyed.x > o.x + 8 * o.s ? 'right' : 'center';
    }
    // (Kept out of the other one, it stands where it has been put by that, and that is on what it stands on.)
    for (const { me } of D.live() ? pair : []) {
      const o = !me.moving && !me.held && me.anchor?.dx !== undefined && me.anchor.ledge.geom();
      if (o && Math.abs(o.x1 + me.anchor.dx - me.x) > 0.01) me.anchor = { ...me.anchor, dx: me.x - o.x1 };
    }
    // (Now that everybody is where they are: what flies, burns or goes off there.)
    if (D.live() && !over) { F.kit.frame(now, dt); for (const q of pair) F.flashes(q, now); }
  };
  function fits() {
    const o = boxOf(place);
    return o && o.l >= -2 && o.r <= Math.min(o.q.x2, env.W) + 2 && o.y - (ceiling() ?? 0) >= place.tall - 2 && pair.every(q => spotScale(q.me, { ledge: base }) === q.s);
  }
  // Called off: there is no winner, and nothing of it is left.
  function callsOff() { D.settled = { off: true }; D.over = true; tell('called off'); }
  // Whether it goes on at all, and whether time is up: before anything else in a frame, and before a blow counts, so that nothing comes after that.
  function judges(now) {
    if (over || !D.live()) return;
    if (!fits()) callsOff(); else if (started && !decided() && now - t0 > RULES.last) timeUp();
  }
  function frame(now) {
    judges(now);
    if (!D.live()) { undo(); return; }
    if (started) sees(now);
    // (Whatever is still going on when all is decided comes to its end, or is cut short.
    // And whoever is on the way back to its bed doesn't come there any more.)
    if (decided()) { since ??= now; for (const { f, state } of pair) if (f.act && (state === 'out' || now - since > 3000)) f.act.cut = true; }
    // (What was put up for that bed goes when it's over.)
    for (const it of F.own) if (it.screen && it.until === Infinity && F.war?.wall !== it) it.until = now + 700;
    if (now - asked > ASKS) { asked = now; if (inTheWay(D, place) && asksAway(D, place) === false) callsOff(); }
  }
  // (Nobody else chooses a place in there meanwhile: apart.js.)
  const eye = { kind: 'bedfight', owner: null, keeps(me) { const o = D.fighters.includes(me) ? null : boxOf(place); return o && { l: o.l, r: o.r, t: o.y - place.tall, b: o.y + 1 }; }, me: left.me, ledge: base, dx: 0, x: 0, y: 0, drawFront: frame };
  props.add(eye);

  // ----- the end -----
  // (As often as it is asked for, at any moment.)
  function undo() {
    if (over) return;
    over = true;
    props.delete(eye);
    Object.assign(D, { area: given.area, ledges: given.ledges, apart: given.apart });
    F.kit.ends();
    ground.ends();
    for (const it of [...F.own]) it.ends();
    const live = D.live(), won = D.settled?.winner;
    for (const q of pair) {
      props.delete(q.held); q.b.on = false; feet.upright(q);
      if (live && q.cover && D.settled && !D.settled.off) F.packs(q, q.me === won && stands(q)); else q.cover?.leaves();
    }
  }

  D.joy = F.joy;
  Object.assign(its, { turn, away: me => !over && of(me).state === 'out', saves, undo });
  return { builds };
}
