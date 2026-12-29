// What the two of a duel with beds do, and how one chooses it (playerbedfight.js). Not an ability itself.
//
// Nobody goes through a list. A few times a second one looks at how it stands (sees), and every move in ROWS says how much it would like to be the next one:
// nothing at all, or a number, the more the likelier. Whoever adds a move adds a row. A move is short, or it looks at every frame whether it still
// makes sense, so that whatever the other one does gets an answer at once. A blow ends any of them.

import { clockNow } from '../clock.js';
import { env, clamp, rand, chance, weighted, wait, tick } from '../core.js';
import { SPEED } from './playerbedfeet.js';
import { makeKit } from './playerbedkit.js';
import { makeRaid } from './playerbedraid.js';
import { makeSword } from './playerbedsword.js';

const NEAR = 1.9;                // so many blocks apart (from middle to middle) they are at each other's throat

export function makeMoves(F) {
  const { D, ground, feet, bedAt, stands } = F, { runs, jumps } = feet, sword = F.sword = makeSword(F), { cut, inReach } = sword, raid = F.raid = makeRaid(F), kit = F.kit = makeKit(F);
  const dirTo = q => Math.sign(q.foe.me.x - q.me.x) || q.dir, U = () => env.S;

  // Whether it can't get any further away from the other one: something is right behind it that is too high for it.
  const cornered = q => { const high = feet.rise(q, -dirTo(q), 3); return !!high && !feet.canHop(high); };

  // ---------- how it stands ----------
  // far: how far apart they are, in blocks; higher: how much higher the other one's feet are, too; there: whether it can be fought at all just now; home: how far
  // the other one is from this one's bed, and goal: this one from the other one's. raids, guards: whose bed it is about now; between: the other one is on the way
  // there; walled: something two blocks high stands between them; below: the other one is up on something that is too high for it.
  function sees(q) {
    const o = q.foe, block = 9 * U(), now = clockNow();
    return { now, o, far: Math.abs(o.me.x - q.me.x) / block, higher: (ground.feet(o.me) - ground.feet(q.me)) / block, there: sword.up(o), hits: q.f.hp, theirs: o.f.hp, bed: stands(q), theirBed: stands(o),
      home: Math.abs(o.me.x - bedAt(q)) / block, goal: Math.abs(q.me.x - bedAt(o)) / block, mine: Math.abs(q.me.x - bedAt(q)) / block, stunned: feet.falls(o), late: F.late(now),
      raids: F.war?.by === q, guards: F.war?.on === q, between: sword.up(o) && (o.me.x - q.me.x) * (bedAt(o) - o.me.x) > 0, walled: !!raid.wallTo(q), cornered: cornered(q), below: ground.feet(o.me) - ground.feet(q.me) > 7 * q.s && !feet.falls(q) && !feet.canHop(feet.rise(q, dirTo(q), 14)) };
  }

  // ---------- in between ----------
  const above = q => ground.feet(q.me) - ground.feet(q.foe.me) > 7 * U() && Math.abs(q.foe.me.x - q.me.x) < 45 * U();
  // So many cuts in a row, each when the other one is where it gets to it: after it for a block or two, and off it goes again.
  async function goesAt(g, q, how) {
    let had = null;
    try { had = await comes(g, q, how); } finally { if (had !== 'walled') q.next = Math.max(q.next, clockNow() + rand(...F.RULES.rest) * F.keen(q)); }
  }
  const raises = q => { const high = feet.rise(q, dirTo(q)); return high && !feet.canHop(high); };
  async function comes(g, q, { cuts, ms = 700, how = null }) {
    const o = q.foe;
    q.row = 0;
    for (let i = 0; i < cuts; i++) {
      if (i && o.f.hp === 1 && o.has.food === 'fruit' && kit.due('fruit')) return;
      if (i && !stands(o) && o.f.hp === 1 && !F.left().includes('row')) return;
      // (Up to it: no closer than the sword needs. From on top of something one jumps down on it instead.)
      const t0 = clockNow();
      while (!inReach(q)) {
        if (!sword.up(o) || clockNow() - t0 > (i ? 420 : ms) || !feet.falls(q) && above(q)) return;
        const at = clockNow();
        const beside = await runs(g, q, () => o.me.x - dirTo(q) * 11 * U(), { ms: 60, near: 2.5, fast: o.flees ? 1.35 : 1 });
        // (Right below it, and it is out of its reach up there: up at it.)
        if (beside && !inReach(q) && !feet.falls(q) && sword.up(o)) jumps(q, { vx: dirTo(q) * 25 });
        // (Always a frame at least: it may be right there already, and still stunned.)
        if (!feet.falls(q) || clockNow() === at) await tick(g);
        // (Something is in between that it doesn't get over.)
        if (!q.b.air && clockNow() - q.b.blocked < 100) {
          if (raid.wallTo(q)) return 'walled';
          // (Or it stands before something that is too high for it, its own cover with a step missing: then it needs one of its own there.)
          if (!inReach(q) && raises(q)) { q.stopped = clockNow(); return; }
        }
      }
      if (!await cut(g, q, { how: how ?? (i % 2 ? 'up' : 'down'), raise: i ? 55 : 80 })) return;
    }
  }
  // Off toward the other one, and down on it with the sword.
  async function jumpsAt(g, q, drop = false) {
    const o = q.foe, { b } = q;
    q.high = ground.feet(q.me) > 8 * q.s;
    feet.face(q.me, o.me);
    const d = Math.abs(o.me.x - q.me.x) / U() - 12;
    b.go = dirTo(q) * SPEED;
    // From the roof, push off the lip rather than winding up for height.
    jumps(q, drop ? { blocks: 0.1, vx: b.go } : { vx: dirTo(q) * clamp(d / 0.4, 30, SPEED * 1.15) });
    const t0 = clockNow();
    q.row = 0;
    try {
      while (b.air) {
        if (b.vy < 30 && inReach(q, 1)) { await cut(g, q, { how: 'jump', raise: 90 }); break; }
        await tick(g);
      }
      if (clockNow() - t0 > 60 && !b.air && inReach(q)) await cut(g, q, {});
    } finally { b.go = 0; }
    await feet.lands(g, q);
  }
  // Back out of a cut that is on its way, in the last moment, so that it goes by right in front of its nose; and then it's the other one that is open.
  async function hopsOut(g, q) {
    const { b } = q, away = -dirTo(q);
    while (clockNow() < q.hop) await tick(g);
    q.hop = 0;
    feet.face(q.me, q.foe.me);
    b.go = away * SPEED;
    try { jumps(q, { blocks: 0.45, vx: away * SPEED * 1.15 }); await feet.lands(g, q); } finally { b.go = 0; }
    q.next = clockNow() + (chance(0.6) ? 0 : rand(200, 600));
  }
  // A hop back out of its reach, with its eyes on it, and right in again when the other one has cut through thin air.
  async function hopsBack(g, q) {
    const { b } = q, away = -dirTo(q);
    feet.face(q.me, q.foe.me);
    b.go = away * SPEED;
    // (Up on what is right behind it, if there is anything.)
    const high = feet.rise(q, away, 6);
    try { if (high && feet.canHop(high)) jumps(q, { vx: away * SPEED * 0.95 }); else jumps(q, { blocks: 0.55, vx: away * SPEED * 0.95 }); await wait(40, g); await feet.lands(g, q); await wait(rand(0, 90), g); } finally { b.go = 0; }
  }
  // Never still: back a little and in again, or in and out, for the moment before something comes of it.
  async function dances(g, q, ms = rand(180, 360)) {
    const { me, b } = q, t0 = clockNow();
    let back = chance(0.55) ? 1 : -1;
    try {
      while (clockNow() - t0 < ms) {
        const d = Math.abs(q.foe.me.x - me.x) / (9 * U()), way = d < 1.7 ? -1 : d > 3.4 ? 1 : back * (clockNow() - t0 < ms * 0.55 ? -1 : 1);
        feet.face(me, q.foe.me);
        b.go = way * dirTo(q) * SPEED * (way < 0 ? 0.7 : 0.9);
        // (Onto what is in its way, or off the other way.)
        const high = b.air ? 0 : feet.rise(q, way * dirTo(q), 2);
        if (high) { if (feet.canHop(high) && chance(0.5)) jumps(q); else back = -back; }
        await tick(g);
        if (inReach(q, -1) && way > 0) return;
      }
    } finally { b.go = 0; }
  }
  // How many cuts in a row. (The last ones of all as the end has them.)
  const many = q => {
    const at = rand(0, 1), n = at < F.RULES.rows[0] ? 1 : at < F.RULES.rows[0] + F.RULES.rows[1] ? 2 : 3;
    return stands(q.foe) ? (F.early() ? Math.min(n, 2) : n) : q.plan === 'row' ? 3 : Math.min(n, Math.max(1, q.foe.f.hp - 1));
  };

  // ---------- the last blow ----------
  // The other one has no bed any more. With hits enough left, it is to go with three in a row; with one left it runs away and is caught, or whoever is after it gets up on a
  // cover and comes down on it. (Nobody runs from one that has just one left itself.) Never the way the last one ended here (F.left).
  function plans(q, k) {
    const o = q.foe, last = !stands(o) && k.there && k.theirs === 1;
    if (stands(o) || !k.there) { q.plan = null; return; }
    // Save an arrow for a runner, or drive it towards a real edge. The
    // other choices are made afresh only after this opening closes.
    if (last && !q.finish && !['arrow', 'edge', 'blast', 'ball'].includes(o.plan)) {
      const ends = F.left(), forced = F.requested;
      const shot = ends.includes('arrow') && (forced || q.has.bow || q.reserve);
      const edge = ends.includes('edge') && kit.edge(o) && (forced || F.drawn(56) < 0.19);
      const blast = ends.includes('blast') && (forced || o.has.dynamite && F.drawn(57) < 0.6);
      q.finish = forced || (edge ? 'edge' : blast ? 'blast' : shot ? 'arrow' : 'cut');
      if (['arrow', 'edge', 'blast', 'ball'].includes(q.finish)) {
        Object.assign(q, { plan: q.finish, planned: k.now });
        if (o.f.act && !feet.falls(o) && !o.cutting && !kit.live) o.f.act.cut = true;
      }
    }
    if (['arrow', 'edge', 'blast', 'ball'].includes(q.plan)) {
      if (k.now - q.planned < (F.requested ? 10000 : 3700)) return;
      q.plan = null;
    }
    if (last && F.requested === 'top' && q.planned === -Infinity) {
      // A broken step. Spring from the next intact one instead.
      q.plan = null;
    }
    if (q.plan === 'top' && k.far > 7 && !F.requested) q.plan = 'run';                    // (too far off for that)
    if (q.plan === 'run' || q.plan === 'top') { if (last && !F.requested && k.now - q.planned > (q.plan === 'top' ? 3500 : 6500)) Object.assign(q, { plan: q.plan === 'run' ? 'any' : 'run', planned: k.now }); return; }
    // Choose once for both sides. Reconsidering on each move would
    // almost always give three cuts before a runner got a chance.
    if (!last && !F.RULES.ends?.length && F.drawn(58) >= 0.76) return;
    const can = F.left().filter(how => ['row', 'top', 'run'].includes(how) && (last ? how !== 'row' : how === 'row') && (how !== 'run' || k.hits > 1 || F.requested === 'run'));
    if (last ? q.plan !== 'any' : q.plan !== 'row') Object.assign(q, { plan: can.length ? can[Math.floor(rand(0, can.length))] : null, planned: k.now });
  }
  // Away from the other one, as far as it goes.
  async function flees(g, q) {
    const { me } = q, away = -dirTo(q), t0 = clockNow();
    // (Nowhere to go any more: then it turns round.)
    if (Math.min(...F.pair.map(p => Math.abs(bedAt(p) + p.dir * F.half * p.s - me.x))) < 14 * U() && feet.rise(q, away, 12)) { q.foe.plan = 'any'; q.fled = clockNow(); return; }
    q.flees = true;
    try { await runs(g, q, () => me.x + away * 30 * U(), { fast: 0.95, ms: 900, until: () => clockNow() - t0 > 250 && dirTo(q) === away }); if (clockNow() - q.stuck < 50) q.foe.plan = 'any'; } finally { q.flees = false; q.fled = clockNow(); }
  }
  // Up on the nearest cover.
  async function goesUp(g, q) {
    const { me } = q, on = [...F.pair].sort((a, b) => Math.abs(bedAt(a) - me.x) - Math.abs(bedAt(b) - me.x))[0], x = () => bedAt(on) + on.dir * (F.room - 0.5) * 9 * on.s;
    // (The other one is in its way: then it's done another way.)
    if (!await runs(g, q, x, { near: 3, ms: 2200 }) && clockNow() - q.stuck < 50) q.planned = -Infinity;
    await feet.lands(g, q);
    if (ground.feet(me) < 8 * q.s) q.planned = -Infinity;
  }
  // (Whoever stands with its back to the wall hits, tired or not.)
  const tired = (q, k) => k.now < q.next && !(k.cornered && k.far < 2.6) || kit.star === q.foe || q.plan === 'run' && !q.foe.flees && k.theirs === 1 || q.plan === 'top';

  // Its own bed has just gone, and nothing is left to keep: at the other one, wherever it is just now, and down on it from up there.
  const allIn = (q, k) => k.there && (k.now < q.allIn && !k.bed || k.raids && raid.blocked(q));
  async function goesAllIn(g, q) {
    q.next = 0;
    if (!feet.falls(q) && above(q)) await jumpsAt(g, q); else await goesAt(g, q, { cuts: many(q), ms: 2600 });
    if (inReach(q, 6)) q.allIn = 0;
  }

  const ranged = q => q.plan === 'arrow' || q.plan === 'ball';
  async function runsForCover(g, q) {
    const away = -dirTo(q);
    q.flees = true;
    try {
      await runs(g, q, () => q.me.x + away * 28 * env.S, { ms: 680, fast: 0.8, until: () => !ranged(q.foe) });
    } finally { q.flees = false; q.fled = clockNow(); }
  }
  async function aimsAhead(g, q) {
    const o = q.foe;
    if (raid.wallTo(q)) return raid.through(g, q);
    const far = () => Math.abs(q.me.x - o.me.x) / env.S;
    if (far() < 23 || !o.flees) {
      await runs(g, q, () => q.me.x - dirTo(q) * 25 * env.S, { back: true, ms: 230, until: () => o.flees && far() > 28 });
      if (!o.flees) return;
    }
    if (kit.live || !sword.up(o)) return;
    if (q.plan === 'ball') { q.has.fireball ||= 1; await kit.atIt(g, q); }
    else {
      if (q.reserve) { q.has.bow++; q.reserve = false; }
      await kit.shoots(g, q, 'bow', true);
      if (!F.requested && !q.has.bow) q.plan = null;
    }
  }

  // ---------- what there is to choose from ----------
  // [its name, how much it would like to be next, what it does]
  const ROWS = [
    ['holds its breath', (q, k) => (k.now < F.breath ? Infinity : 0), (g, q) => F.holdsBreath(g, q)],
    ...kit.urgent,
    ['is thrown', (q, k) => (feet.falls(q) ? Infinity : 0), g => feet.lands(g, F.of(g.me))],
    ['down to the miner', (q, k) => q.defend && k.there && k.higher < -0.7 && k.far < 6 && !k.walled ? Infinity : 0, (g, q) => jumpsAt(g, q, true)],
    ['hops out of it', (q, k) => (q.hop ? Infinity : 0), (g, q) => hopsOut(g, q)],
    // ----- what else they have with them (playerbedkit.js) -----
    ['runs for cover', (q, k) => ranged(k.o) && k.hits === 1 && !k.bed && (!kit.live || kit.live.by === k.o) ? Infinity : 0, runsForCover],
    ['aims ahead', (q, k) => ranged(q) && k.there && !kit.live && !kit.rider && k.theirs === 1 ? Infinity : 0, aimsAhead],
    ...kit.rows,
    // Press for the knock-out that makes a race with the light possible,
    // or for the two cuts that send the other one looking for its pear.
    ['presses with the sword', (q, k) => kit.prepares(q) && k.there && k.now - q.stopped > 400 && !k.walled && !k.below && !k.o.cutting && k.now > q.ready ? Infinity : 0,
      (g, q) => goesAt(g, q, { cuts: 2, ms: 1050 })],
    ['goes for whoever does that', (q, k) => (k.there && k.far < 8 && !k.walled && kit.wants(q) ? 80 : 0), (g, q) => goesAt(g, q, { cuts: kit.hot(q) || kit.hot(q.foe) ? 2 : 1, ms: 1100 })],
    ['all or nothing', (q, k) => (allIn(q, k) && !k.walled ? 300 : 0), goesAllIn],
    // ----- the other one's bed -----
    ['goes for its bed', (q, k) => (!k.raids || !k.theirBed || k.there && raid.blocked(q) || k.between || kit.hot(k.o) || k.there && k.now < F.war.sword ? 0 : F.war.rush ? 90 : !k.there || k.far > 3.4 || raid.screened(q) ? 30 : 12), (g, q) => raid.raids(g, q)],
    ['over the other one', (q, k) => (!k.raids || !k.between || F.war.over || k.higher >= 0.5 ? 0 : F.war.rush ? 90 : k.far > 2.4 && k.far < 7 ? 2.6 : 0), (g, q) => raid.goesOver(g, q)],
    // ----- its own -----
    ['through its blocks', (q, k) => (!k.walled || ground.feet(q.me) > 12 * q.s ? 0 : allIn(q, k) ? 300 : k.guards && k.o.raiding && k.mine > k.home ? 30 : !tired(q, k) && k.there ? 5 : 0.3), (g, q) => raid.through(g, q)],
    ['down on it', (q, k) => (k.there && k.higher < -0.8 && k.far < (q.plan === 'top' ? 7 : 5) ? (q.plan === 'top' ? 60 : k.o.raiding ? (k.now > q.ready ? 14 : 0) : tired(q, k) ? 0 : 4) : 0), (g, q) => jumpsAt(g, q)],
    ['puts a step there', (q, k) => (k.now < q.stepped ? 0 : feet.shut(q) || k.now - q.stopped < 200 ? 20 : k.guards && k.there && k.below && k.home < 6 && ground.feet(q.me) < 2 ? 14 : 0), (g, q) => raid.stepsUp(g, q)],
    ['throws it out', (q, k) => (k.guards && !k.below && k.there && k.now - q.stopped > 400 && k.home < 6 && !k.walled && k.higher > -0.8 && (k.o.raiding ? k.now > q.ready : !tired(q, k)) ? 9 : 0), (g, q) => goesAt(g, q, { cuts: chance(F.RULES.alone) ? 1 : 2, ms: 900 })],
    ['closes the hole', (q, k) => (!k.bed || !q.fills || k.late || kit.hot(q) || k.mine > 7 || k.there && (k.far < 3 || k.home < k.mine) || !raid.hole(q) ? 0 : 7), (g, q) => raid.closes(g, q, () => sword.up(q.foe) && Math.abs(q.foe.me.x - q.me.x) < 22 * U())],
    // ----- the last blow -----
    ['runs away', (q, k) => (q.foe.plan === 'run' && k.there && !k.bed && k.hits === 1 && k.far < 7 ? 40 : 0), (g, q) => flees(g, q)],
    ['goes up', (q, k) => (q.plan === 'top' && k.there && ground.feet(q.me) < 8 * q.s ? 40 : 0), (g, q) => goesUp(g, q)],
    ['catches it', (q, k) => (q.plan === 'run' && q.foe.flees ? 40 : 0), (g, q) => goesAt(g, q, { cuts: 1, ms: 1600 })],
    // ----- with the sword -----
    ['cuts', (q, k) => (k.there && k.far < NEAR && Math.abs(k.higher) < 1.4 && !tired(q, k) ? 6 : 0), (g, q) => goesAt(g, q, { cuts: many(q), ms: 250 })],
    ['runs at it', (q, k) => (k.there && k.now - q.stopped > 400 && k.far >= NEAR && !tired(q, k) ? 2 + k.far / 2 : 0), (g, q) => goesAt(g, q, { cuts: many(q) })],
    ['jumps at it', (q, k) => (k.there && k.far > 1.6 && k.far < 4.6 && !tired(q, k) ? 1.1 : 0), (g, q) => jumpsAt(g, q)],
    ['puts a block in its way', (q, k) => (k.there && !k.raids && k.far > 2.6 && k.far < 5 && k.now > q.built ? (tired(q, k) ? 2.4 : 0.5) : 0), (g, q) => raid.blocksIt(g, q)],
    ['builds itself up', (q, k) => (k.there && !k.o.raiding && k.far > 2.8 && k.far < 6.5 && k.now > q.built ? 1.5 : 0), (g, q) => raid.buildsUp(g, q, jumpsAt)],
    ['hops back', (q, k) => (k.there && k.far < 2.4 && !k.cornered ? (tired(q, k) ? 3 : 0.7) : 0), (g, q) => hopsBack(g, q)],
    ['dances', (q, k) => (k.guards && k.o.raiding ? 0.02 : k.there ? (tired(q, k) ? 1.8 : 0.3) : 0.01), (g, q) => dances(g, q)],
    ['waits for it', (q, k) => (!k.there ? 1 : 0), (g, q) => meets(g, q)],
  ];
  // The other one is on its way back: up to where it will come down.
  async function meets(g, q) {
    const o = q.foe, x = () => bedAt(o) + o.dir * (F.half + 2.2 * 9) * o.s, t0 = clockNow();
    await runs(g, q, x, { until: () => sword.up(o), ms: 1500 });
    while (!sword.up(o) && clockNow() - t0 < 300) await tick(g);
  }

  // ---------- one after the other ----------
  function chooses(q) {
    const k = sees(q);
    plans(q, k);
    const all = ROWS.map(([name, likes, does]) => ({ name, does, w: likes(q, k) }));
    const first = all.find(r => r.w === Infinity) ?? weighted(all.filter(r => r.w > 0), r => r.w * (r.name === q.last ? 0.6 : 1));
    if (first.name !== 'hops out of it') q.hop = 0;
    q.defend = false;
    q.last = first.name;
    return first;
  }
  return { ROWS, sees, chooses, dirTo };
}
