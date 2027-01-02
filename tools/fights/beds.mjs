// Duels of two player skins with their beds (engine/abilities/playerbedfight.js), without drawing them, and what can be counted in them: how
// long, how often one comes back, who wins, on which side, and with its bed gone first. The same numbers give the same fights.
//   node tools/fights/count.mjs --beds 200 [--from 0] [--on window] [--rules hits=3,raids.0=5000] [--brings dynamite,jump] [--kinds wool,stone] [--ends arrow] [--say 3] [--tries 1] [--watched bit]
// Every second one is the same two the other way round. say: so many of them are told step by step. tries: how the tries at a bed went. watched: with that one there, too, anywhere on
// the same ground, which watches: does it stay out of the way?
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const S = 6, W = 1920, H = 1080;
const WINDOW = { id: 'top', kind: 'edge', x1: 420, x2: 1500, y: 520 };
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)} %` : '-');

// One of them to its end: what can be counted in it.
export async function bedFight({ live, duelOn, props, overlap }, a, b, seed, { on = 'floor', size = S, width = W, height = H, surfaces = [WINDOW], at = null, each = null, watched = null } = {}) {
  const rnd = randomFrom(seedOf(`beds:${seed >> 1}`)), world = await live(watched ? [a, b, watched] : [a, b], { surfaces, size, width, height, seed: `beds:${seed}`, alive: !!watched, options: { gatherings: 'never' } });
  const r = { a, b, seed, ms: 0, begun: false, winner: null, side: null, end: null, over: 0, deep: 0, frames: 0, left: 0, unseen: 0, cuts: 0, backwards: 0, errors: 0, off: 0, still: [], stuckIn: [], slits: 0, aloft: 0, met: false, inside: 0, stays: 0, watching: 0, fought: 0, laps: 0, lapped: 0, lapAt: null, cord: 0, watched: 0, waits: 0, carries: 0, after: [] };
  try {
    const [x1, x2] = at ?? (on === 'floor' ? [500 + 300 * rnd(), 1000 + 300 * rnd()] : [560 + 200 * rnd(), 1050 + 300 * rnd()]);
    world.place(a, on === 'floor' ? 'floor' : 'top', x1); world.place(b, on === 'floor' ? 'floor' : 'top', x2);
    if (watched) world.place(watched, on === 'floor' ? 'floor' : 'top', on === 'floor' ? 200 + 1500 * rnd() : 470 + 980 * rnd());
    await world.play(200);
    const had = props.size, pair = [a, b].map(world.me), t0 = world.now, was = pair.map(() => ({ x: 0, up: 0, arm: 0, n: 0, in: 0, holds: 0, lost: 0, went: false }));
    const motion = [], open = new Map(), cuts = new Set();
    let D = null, n = 0, both = 0, lap = 0, before = t0, decided = null, seen = 0;
    world.runtime.on('drawn', now => {
      const sides = D?.beds?.sides, fights = sides && !D.result && D.endAt < Infinity && !D.decided && !D.stop;
      // Once it is decided: so high over the ground one of them gets, its pixels.
      const o = sides && !fights && D.beds.place.base.geom();
      // (But for one that was in the middle of a great leap just then.)
      if (o && duelOn() === D) for (const { me, b, state, f } of sides) {
        const up = (o.y - me.y + me.jump) / size;
        if (me.alpha === 1 && !b.flung && up > r.aloft) {
          r.aloft = up;
          r.highest = [Math.round(now - t0), me.design.id, state, f.doing, Math.round(me.y), Math.round(me.jump), b.on, b.air, !!b.rolls];
        }
      }
      // Sample the painted front, independently of the route the miner took.
      if (sides && D.endAt < Infinity && !D.result) for (const q of sides) {
        if (q.cutting && !cuts.has(q.cutting)) {
          cuts.add(q.cutting);
          r.cuts++;
          if ((q.foe.me.x - q.me.x) * q.me.face < 0) r.backwards++;
        }
        const clear = [0, 1].some(at => !q.cover.blocks.some(b => b.there && b.at === at && !b.up && b.near > 0));
        if (!q.cover.bed) {
          if (open.has(q) && now - open.get(q) < 400) r.unseen++;
          open.delete(q);
        } else if (!clear || q.foe.hand !== 'axe') open.set(q, Infinity);
        else if (!Number.isFinite(open.get(q))) open.set(q, now);
      }
      if (fights) {
        const { ground } = D.beds, boxes = ground.boxes(), breath = pair.some(me => /holds|goes to its bed/.test(D.f.get(me).doing));
        // Some gaps between blows are busy. Keep the two moves and
        // positions twice a second so we can see what took the time.
        if (n % 30 === 0) motion.push([Math.round(now - t0), ...sides.map(q => [q.f.doing, Math.round(q.me.x / size), Math.round(ground.feet(q.me) / size)])]);
        // Two blocks side by side with a slit in between that is too narrow for anybody.
        if (n % 6 === 0 && boxes.some(a => boxes.some(b => Math.abs(b.b - a.b) < 1 && b.l - a.r > 0.1 && b.l - a.r < 1.5 * size))) r.slits++;
        // Whoever stands still for longer than half a second, with nothing going on in its hand either; and both of them.
        const still = pair.map((me, i) => {
          const q = was[i], up = me.y - me.jump, arm = typeof me.pose.armR === 'number' ? me.pose.armR : 0, is = !breath && me.alpha >= 0.5 && Math.abs(me.x - q.x) < 0.1 * me.s && Math.abs(up - q.up) < 0.1 * me.s;
          q.n = is && Math.abs(arm - q.arm) < 0.01 ? q.n + 1 : 0;
          if (q.n === 31) r.still.push([Math.round(now - t0), me.design.id.slice(5), D.f.get(me).doing]);
          Object.assign(q, { x: me.x, up, arm });
          // How deep it is in a block, without its arms: the smaller way out of it, its pixels. (Some frames of that are a cover that has just been put up beside it.)
          const w = me.shapes.normal.bw / 2 * me.s, low = ground.feet(me), tall = (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
          const deep = me.alpha < 0.5 || me.sink ? 0 : Math.max(0, ...boxes.map(o => Math.min(me.x + w - o.l, o.r - me.x + w, low + tall - o.b, o.t - low))) / me.s;
          q.in = deep > 2 ? q.in + 1 : 0;
          if (q.in === 6) r.stuckIn.push([Math.round(now - t0), me.design.id.slice(5), D.f.get(me).doing, Math.round(deep)]);
          return is;
        });
        // Their bodies, without arms, over each other by more than a third; and for how long at a time.
        const [p, q] = pair, body = me => ({ w: me.shapes.normal.bw * me.s, h: (me.shapes.normal.bh + me.shapes.normal.leg) * me.s, low: ground.feet(me) }), [P, Q] = [body(p), body(q)], ms = now - before;
        const share = pair.some(me => me.alpha < 0.5 || me.sink) ? 0 : Math.max(0, Math.min(P.w, Q.w, (P.w + Q.w) / 2 - Math.abs(p.x - q.x))) * Math.max(0, Math.min(P.low + P.h, Q.low + Q.h) - Math.max(P.low, Q.low)) / Math.min(P.w * P.h, Q.w * Q.h);
        r.fought++;
        if (share > 1 / 3) { r.laps++; lap += ms; if (lap > r.lapped) Object.assign(r, { lapped: Math.round(lap), lapAt: [Math.round(now - t0), Math.round(P.low / p.s), Math.round(Q.low / q.s), pair.map(me => D.f.get(me).doing).join(' + ')] }); } else lap = 0;
        // As long as a cord burns: whether both stand there, or whoever has put it there.
        const live = D.beds.live?.();
        if (live?.kind === 'dynamite' && live.down && !breath) { r.cord += ms; if (still[0] && still[1]) r.watched += ms; if (still[pair.indexOf(live.by.me)]) r.waits += ms; }
        // How long somebody has something in its hand that it doesn't use, and from its own bed's end until it cuts at the other one again.
        sides.forEach((q, i) => {
          const o = was[i], thing = q.hand && (q.hand.block || q.hand.draws) && q.b.on;
          o.holds = thing ? o.holds + ms : 0;
          r.carries = Math.max(r.carries, Math.round(o.holds));
          if (!q.cover.bed) o.lost ||= now;
          if (o.lost && !o.went && q.cutting) { o.went = true; r.after.push(Math.round(now - o.lost)); }
        });
        before = now;
        both = still[0] && still[1] && was.every(q => q.n) ? both + 1 : 0;
        if (both === 30) r.still.push([Math.round(now - t0), 'both', pair.map(me => D.f.get(me).doing).join(' + ')]);
      }
      if (!fights) before = now;
      if (watched && fights) {
        const me = world.me(watched), { place } = D.beds, q = place.base.geom();
        r.watching++;
        if (q && Math.abs(me.y - q.y) < 2 && me.jump < 2 * size && me.x > q.x1 + place.from && me.x < q.x1 + place.to) { r.inside++; if (!me.moving) r.stays++; }
      }
      if (!D || D.over || n % 3) return;
      const p = overlap(...pair, now);
      r.frames++;
      if (p.n >= 3) r.over++;
      if (p.share >= 0.2) r.deep++;
    });
    world.runtime.commands.startDuel(...pair);
    for (;;) {
      await world.frame();
      n++;
      D ??= duelOn();
      const told = D?.beds?.told;
      while (told && seen < told.length) if (told[seen++].what === 'ends') decided = world.now;
      await each?.({ world, D, pair, t: world.now - t0 });
      // (With somebody else there they live on: then until both have something else to do than this duel.)
      if (D && !duelOn() && pair.every(me => me.idle || (watched && D.raw.get(me).n !== me.gen))) break;
      if (world.now - t0 > 90000) { r.end = 'never'; r.stuck = `${duelOn() ? 'in it' : 'over'}: ${pair.map(me => `${me.idle ? 'idle' : 'busy'} ${D?.f.get(me)?.doing} at ${Math.round(me.x)},${Math.round(me.jump)} ${me.anchor?.rest ?? '-'}`).join(' | ')} ${JSON.stringify(Object.keys(D?.result ?? {}))} ${JSON.stringify(D?.beds?.sides?.map(q => [q.state, q.b.air, q.b.off, Math.round(D.ground?.feet(q.me) ?? 0)]))}`; break; }
    }
    r.ms = Math.round(world.now - t0);
    const told = D?.beds?.told ?? [];
    const [gap, start] = read({ told }).quiet;
    if (gap > 4000) r.during = motion.filter(([t]) => t >= start && t <= start + gap + 400);
    r.afterMS = Math.round(world.now - (decided ?? world.now));
    Object.assign(r, { begun: told.length > 0, told, met: !!D?.beds?.sides?.every(q => q.met) });
    r.end ??= Object.keys(D.result ?? { none: 1 })[0]; r.winner = D.result?.winner?.design.id ?? null; r.side = r.winner && (r.winner === a ? 'left' : 'right');
    await world.play(4500);                                      // (what is left of it goes after a while)
    if (!watched) r.left = props.size - had;
    r.errors = world.errors.length;
    if (r.errors) r.error = String(world.errors[0]?.stack).split('\n').slice(0, 4).join(' | ');
    r.stands = !!watched || pair.every(me => me.alpha === 1 && !me.tint && !me.rot);      // (with somebody else there they live on)
  } finally { await world.close(); }
  return r;
}

// What there was in one fight, from what it told.
export function read({ told }) {
  const all = what => told.filter(q => q.what === what), broken = all('broken'), hits = all('hits');
  // Each time somebody was at a block that takes long: whether it got through it before it was thrown out.
  const hard = [];
  let at = null;
  for (const q of told) {
    if (q.what === 'at the hard one' && !at) at = { who: q.who };
    else if (at && (q.what === 'mined' && q.of === 'obsidian' || q.what === 'interrupted' && q.who === at.who)) { hard.push(q.what === 'interrupted'); at = null; }
  }
  const by = how => broken.filter(q => q.way?.includes(how)).length, blasts = all('blast');
  // The longest time in which nothing came of anything, once they fight: ms, since when, and between what.
  const from = told.findLastIndex(q => q.what === 'built'), to = told.findIndex(q => q.what === 'ends');
  let quiet = [0, 0, ''], after = 0;
  for (const [i, q] of told.slice(from, to < 0 ? undefined : to + 1).entries()) {
    if (i && q.t - after > quiet[0]) quiet = [q.t - after, after, `${told[from + i - 1].what} > ${q.what}`];
    after = Math.max(after, q.t + (q.pause ?? 0));
  }
  const drinks = all('drinks'), bites = all('bites'), shots = all('shot'), over = all('over edge');
  const kinds = new Set([...drinks, ...bites, ...shots].map(q => q.name ?? q.kind));
  if (all('dynamite').length) kinds.add('dynamite');
  if (all('fire ball').length || all('leaps').length) kinds.add('fireball');
  return { quiet, kinds: kinds.size, drinks: drinks.length, drank: all('drank').length, bites: bites.length, shelters: all('shelter').length, ate: all('ate').length,
    arrows: shots.filter(q => q.kind === 'bow').length, hooks: shots.filter(q => q.kind === 'rod').length, pierced: all('pierced').length, hooked: all('hooked').length,
    falls: over.length, catches: over.filter(q => q.tries).length, eligible: over.filter(q => q.bed).length, saved: all('saved').length, fell: all('fell').length, sticks: all('dynamite').length, balls: all('fire ball').length + all('leaps').length, leaps: all('leaps').length, leapt: all('leapt').length, above: all('leaps').filter(q => q.over).length, rode: all('rode the blast').length, landed: [...all('leapt'), ...all('rode the blast')].filter(q => q.on).length, hides: all('hides').length, burns: all('burns').length, burnt: all('burnt out').length,
    blown: by('blown'), fired: by('burnt'), broken: broken.length, opened: broken.filter(q => q.way?.some(how => how === 'blown' || how === 'burnt')).length, blasts: blasts.length, planned: blasts.filter(q => q.planned).length, launched: blasts.filter(q => q.launched).length, caught: blasts.flatMap(q => q.hit).length, hitBy: all('hit by the ball').length, back: all('knocked back').length, hopped: all('over the ball').length, rushes: all('rush').length, putOff: all('put off').length, own: all('blast').filter(q => q.hit.some(([id]) => id === q.who)).length, atCover: all('ball at a cover').length, first3: Math.min(...['dynamite', 'fire ball', 'leaps'].flatMap(what => all(what)).map(q => q.t), Infinity),
    rushed: all('rush').some(q => all('raid').some(p => p.who === q.who && p.t > q.t && p.t < q.t + 6000)),
    returns: all('back').length, lastLives: all('back').filter(e => e.lastLife).length, first: broken[0]?.t ?? null, second: broken[1]?.t ?? null, lost: broken[0]?.who ?? null, hits: hits.length, far: hits.filter(q => q.gap > q.most + 1).length, misses: all('misses').length,
    raids: all('raid').length, raid: all('raid')[0]?.t ?? null, out: all('interrupted').length, screens: all('screen').length, overs: all('over').length, filled: all('filled').length, hard, how: all('ends')[0]?.how ?? '-', last: all('ends')[0]?.t ?? told.at(-1)?.t ?? 0 };
}
export function tellBeds(all) {
  const begun = all.filter(r => r.begun).map(r => ({ ...r, ...read(r) })), won = begun.filter(r => r.winner), at = (list, p) => [...list].sort((p, q) => p - q)[Math.floor(list.length * p)] ?? 0, by = f => JSON.stringify(begun.reduce((n, r) => (n[f(r)] = (n[f(r)] || 0) + 1, n), {})).replaceAll('"', '');
  const spread = list => [0.1, 0.25, 0.5, 0.75, 0.9].map(p => (at(list, p) / 1000).toFixed(0)).join('/'), mean = f => (begun.reduce((n, r) => n + f(r), 0) / Math.max(1, begun.length)).toFixed(1), sum = f => begun.reduce((n, r) => n + f(r), 0), had = key => begun.filter(r => r[key] !== null);
  const lost = won.filter(r => r.lost), hard = begun.flatMap(r => r.hard);
  console.log(`Beds: ${all.length} duels, ${begun.length} with beds. Decided after ${spread(begun.map(r => r.last))} s from the first bow (a tenth, a quarter, half, ...), all of it ${spread(begun.map(r => r.ms))}. Ends ${by(r => r.end)}, by ${by(r => r.how)}`);
  console.log(`  bed broken unseen ${sum(r => r.unseen)}, cuts begun with the back to the other one ${sum(r => r.backwards)} of ${sum(r => r.cuts)}`);
  console.log(`  first bed gone in ${pct(had('first').length, begun.length)}, after ${spread(had('first').map(r => r.first))} s, 15 to 28 s ${pct(had('first').filter(r => r.first >= 15000 && r.first <= 28000).length, had('first').length)}; second in ${pct(had('second').length, begun.length)}, ${spread(had('second').map(r => r.second - r.first))} s later; first at a bed after ${spread(had('raid').map(r => r.raid))} s`);
  console.log(`  returns ${by(r => r.returns)}, including ${sum(r => r.lastLives)} on a last life; won by the left one ${pct(won.filter(r => r.side === 'left').length, won.length)} of ${won.length}; whoever lost its bed first won ${pct(lost.filter(r => r.winner === r.lost).length, lost.length)} of ${lost.length}`);
  console.log(`  each has ${['raids', 'out', 'screens', 'overs', 'filled', 'hits', 'misses'].map(key => `${key} ${mean(r => r[key])}`).join(', ')}; hits from afar ${pct(sum(r => r.far), sum(r => r.hits))}; tries at what takes long ${hard.length}, thrown out ${pct(hard.filter(Boolean).length, hard.length)}`);
  console.log(`  still for long ${sum(r => r.still.length)} times in ${begun.filter(r => r.still.length).length}, in a block ${sum(r => r.stuckIn.length)} times in ${begun.filter(r => r.stuckIn.length).length}, over each other in ${pct(all.reduce((n, r) => n + r.over, 0), all.reduce((n, r) => n + r.frames, 0))} of the pictures, by a fifth or more in ${pct(all.reduce((n, r) => n + r.deep, 0), all.reduce((n, r) => n + r.frames, 0))}`);
  const has = f => pct(begun.filter(f).length, begun.length), cord = sum(r => r.cord) || 1;
  console.log(`  drinks or fruit in ${has(r => r.drinks || r.bites)}, finished ${sum(r => r.drank)} of ${sum(r => r.drinks)} drinks and ${sum(r => r.ate)} of ${sum(r => r.bites)} fruit (${pct(sum(r => r.ate), sum(r => r.bites))}), built shelter ${sum(r => r.shelters)} times, different things used ${by(r => r.kinds)}`);
  console.log(`  bow or rod in ${has(r => r.arrows || r.hooks)}, hits with ${sum(r => r.pierced)} of ${sum(r => r.arrows)} arrows and ${sum(r => r.hooked)} of ${sum(r => r.hooks)} hooks, over the edge in ${has(r => r.falls)}, tried the catch ${sum(r => r.catches)} of ${sum(r => r.eligible)} with beds, saved ${sum(r => r.saved)} of ${sum(r => r.falls)} (${pct(sum(r => r.saved), sum(r => r.falls))}), lost ${sum(r => r.fell)}`);
  console.log(`  clock in ${has(r => r.how === 'time')}, more than 60 s in ${has(r => r.ms > 60000)}, after last blow ${spread(begun.map(r => r.afterMS))} s, more than 4.5 s in ${has(r => r.afterMS > 4500)}, at most ${Math.max(0, ...begun.map(r => r.afterMS))} ms, out of reach ${sum(r => r.far)}`);
  for (const r of begun.filter(r => r.afterMS > 4500 || r.falls !== r.fell + r.saved || r.how === 'time').slice(0, 12)) console.log(`end ${r.seed} ${r.how} ${r.last} + ${r.afterMS} ms ${r.falls} over / ${r.fell} lost / ${r.saved} saved`);
  console.log(`  dynamite in ${has(r => r.sticks)}, fire balls in ${has(r => r.balls)}, both in ${has(r => r.sticks && r.balls)}, neither in ${has(r => !r.sticks && !r.balls)}, the first of it after ${spread(begun.filter(r => r.first3 < Infinity).map(r => r.first3))} s; a leap with one in ${has(r => r.leaps)} (there ${sum(r => r.leapt)} of ${sum(r => r.leaps)}; over the other one ${sum(r => r.above)}; up on its cover then, with those who rode on dynamite, ${sum(r => r.landed)} of ${sum(r => r.leapt + r.rode)})`);
  console.log(`  dynamite: ${sum(r => r.sticks)}, gone off ${sum(r => r.blasts)}, somebody caught ${sum(r => r.caught)}, ridden ${sum(r => r.rode)} (planned ${sum(r => r.planned)}, launched ${sum(r => r.launched)}), hidden from ${sum(r => r.hides)}, put off ${sum(r => r.putOff)}, whoever put it there caught ${sum(r => r.own)}; as a cord burns both stand still ${(sum(r => r.watched) / 1000).toFixed(1)} s of ${(cord / 1000).toFixed(0)} s, whoever put it there ${(sum(r => r.waits) / 1000).toFixed(1)} s`);
  console.log(`  fire balls: ${sum(r => r.balls)}, at a cover ${sum(r => r.atCover)}, somebody hit ${sum(r => r.hitBy)}, knocked back ${sum(r => r.back)}, hopped over ${sum(r => r.hopped)}; somebody burnt ${sum(r => r.burns)} times; of ${sum(r => r.broken)} beds dynamite had opened the way to ${pct(sum(r => r.blown), sum(r => r.broken))}, fire to ${pct(sum(r => r.fired), sum(r => r.broken))}, one of them to ${pct(sum(r => r.opened), sum(r => r.broken))}`);
  console.log(`  straight for the bed in ${has(r => r.rushes)}, there before being beaten or seen off in ${pct(begun.filter(r => r.rushed).length, begun.filter(r => r.rushes).length)}`);
  console.log(`  bodies over each other by more than a third in ${(100 * sum(r => r.laps) / (sum(r => r.fought) || 1)).toFixed(2)} % of the pictures, at the most ${Math.max(0, ...begun.map(r => r.lapped))} ms, longer than 200 ms in ${begun.filter(r => r.lapped > 200).length}`);
  console.log(`  nothing came of anything for ${[0.5, 0.75, 0.9, 1].map(p => ((at(begun.map(r => r.quiet[0]), p) || Math.max(...begun.map(r => r.quiet[0]))) / 1000).toFixed(1)).join('/')} s at the longest (half of them, three quarters, nine tenths, all), for more than 4 s in ${begun.filter(r => r.quiet[0] > 4000).length}`);
  const after = begun.flatMap(r => r.after);
  console.log(`  something in its hand that it doesn't use for ${Math.max(0, ...begun.map(r => r.carries))} ms at the most; from the end of its bed until it cuts at the other one ${[0.5, 0.75, 0.9].map(p => (at(after, p) / 1000).toFixed(1)).join('/')}/${(Math.max(0, ...after) / 1000).toFixed(1)} s (half of them, three quarters, nine tenths, all)`);
  for (const r of begun.filter(r => r.quiet[0] > 4000).sort((a, b) => b.quiet[0] - a.quiet[0]).slice(0, 10)) console.log(`qq ${r.a} ${r.b} ${r.seed} ${JSON.stringify(r.quiet)} ${JSON.stringify(r.during)}`);
  for (const r of begun.filter(r => r.lapped > 200).slice(0, 10)) console.log(`oo ${r.a} ${r.b} ${r.seed} ${r.lapped} ms ${JSON.stringify(r.lapAt)}`);
  console.log(`  left behind ${all.filter(r => r.left > 0).length}, not standing ${all.filter(r => !r.stands).length}, errors ${all.filter(r => r.errors).length}, never over ${all.filter(r => r.end === 'never').length}, no thanks ${begun.filter(r => !r.met).length}, sent up too high at the end ${begun.filter(r => r.aloft > 50).length}`);
  for (const r of begun.filter(r => r.aloft > 50)) console.log(`high ${r.seed} ${r.aloft} ${JSON.stringify(r.highest)}`);
  if (all.some(r => r.watching)) console.log(`  whoever watches stands among the beds in ${pct(all.reduce((n, r) => n + r.inside, 0), all.reduce((n, r) => n + r.watching, 0))} of the time, in ${all.filter(r => r.inside > 30).length} of ${begun.length} for longer than half a second; without going anywhere in ${pct(all.reduce((n, r) => n + r.stays, 0), all.reduce((n, r) => n + r.watching, 0))}, in ${all.filter(r => r.stays > 30).length}`);
  for (const r of begun.filter(r => r.still.length || r.stuckIn.length).slice(0, 14)) console.log(`~~ ${r.a} ${r.b} ${r.seed} ${JSON.stringify(r.still)} ${JSON.stringify(r.stuckIn)}`);
  for (const r of all.filter(r => r.errors || r.left > 0 || !r.stands || r.end === 'never' || r.end === 'off').slice(0, 10)) console.log(`!! ${r.a} ${r.b} ${r.seed} ${r.end} left ${r.left} stands ${r.stands} ${r.stuck ?? ''} ${r.error ?? ''}`);
}

export default async function beds({ option, arg }) {
  const { live, designs } = await import('../lib/live.mjs');               // (first: it brings what stands for a page)
  const [{ overlap }, { duelOn }, { props }, { loadAbilities }, { TEST_SKINS }, { testDesign }, { DRAWN }, { RULES }] = await Promise.all(['./squares.mjs', '../../engine/duel.js', '../../engine/stage.js', '../../engine/abilities.js',
    '../skin/test-skins.mjs', '../skin/test-design.mjs', '../../engine/abilities/playerfight.js', '../../engine/abilities/playerbedfight.js'].map(f => import(f)));
  const skins = Object.keys(TEST_SKINS).map(testDesign), n = option('beds', 20), from = option('from', 0), all = [], began = Date.now(), on = arg('on') ?? 'floor';
  for (const design of skins) designs[design.id] = design;
  await loadAbilities(designs);
  DRAWN.beds = true;
  for (const rule of arg('rules')?.split(',') ?? []) { const [name, value] = rule.split('='), [key, i] = name.split('.'); if (!(key in RULES)) throw new Error(`No such rule: ${key}`); if (i === undefined) RULES[key] = Number(value); else RULES[key][i] = Number(value); }
  // (Only one thing of it, and covers of these kinds.)
  for (const key of ['brings', 'kinds', 'ends']) if (arg(key) !== undefined) RULES[key] = arg(key).split(',').filter(what => what !== 'none');
  for (let k = from; k < from + n; k++) {
    if (Date.now() - began > option('minutes', 9) * 60000) { console.log(`Out of time after ${all.length} of ${n}`); break; }
    const pair = [skins[(k >> 1) % skins.length].id, skins[((k >> 1) + 1 + Math.floor((k >> 1) / skins.length) % (skins.length - 1)) % skins.length].id], [a, b] = k % 2 ? [...pair].reverse() : pair;
    const r = await bedFight({ live, duelOn, props, overlap }, a, b, k, { on, watched: arg('watched') });
    all.push(r);
    if (k - from < option('say', 0)) console.log(k, a, b, r.end, r.winner, r.told.map(q => `${(q.t / 1000).toFixed(1)} ${q.who?.slice(5) ?? ''} ${q.what}`).join(' | '));
    // (Its course in short: the tenths of a second, whose, and what became of it.)
    const { told, ...more } = r;
    if (option('lines', 0)) console.log(`@beds ${JSON.stringify({ ...more, told: told.map(q => `${Math.round(q.t / 100)}${q.who === a ? 'L' : q.who ? 'R' : ''} ${q.what}`).join() })}`);
  }
  if (option('tries', 0)) {
    // Every try at a bed: by the cover and the way in, and by how many hits whoever went for it had left.
    const w = {};
    for (const t of all.flatMap(r => r.told).filter(t => t.what === 'has tried')) for (const key of [`${t.kind}, from the ${t.way}`, `with ${t.hits} left`]) { const e = w[key] ??= { n: 0, done: 0, ms: 0, left: 0 }; e.n++; e.done += t.done; e.ms += t.ms; e.left += t.done ? 0 : t.left; }
    for (const [key, e] of Object.entries(w).sort()) console.log(`  tries at ${key}: ${e.n}, ${pct(e.done, e.n)} of them to its end, ${(e.ms / e.n / 1000).toFixed(1)} s, else ${(e.left / Math.max(1, e.n - e.done) / 1000).toFixed(1)} s of work left`);
  }
  tellBeds(all);
  console.log(`${Math.round((Date.now() - began) / 1000)} s`);
}
