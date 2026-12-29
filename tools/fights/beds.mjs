// Duels of two player skins with their beds (engine/abilities/playerbedfight.js), without drawing them, and what can be counted in them: how
// long, how often one comes back, who wins, on which side, and with its bed gone first. The same numbers give the same fights.
//   node tools/fights/count.mjs --beds 200 [--from 0] [--on window] [--rules hits=3,raids.0=5000] [--say 3] [--tries 1] [--watched bit]
// Every second one is the same two the other way round. say: so many of them are told step by step. tries: how the tries at a bed went. watched: with that one there, too, anywhere on
// the same ground, which watches: does it stay out of the way?
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const S = 6, W = 1920, H = 1080;
const WINDOW = { id: 'top', kind: 'edge', x1: 420, x2: 1500, y: 520 };
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)} %` : '-');

// One of them to its end: what can be counted in it.
export async function bedFight({ live, duelOn, props, overlap }, a, b, seed, { on = 'floor', size = S, width = W, height = H, surfaces = [WINDOW], at = null, each = null, watched = null } = {}) {
  const rnd = randomFrom(seedOf(`beds:${seed >> 1}`)), world = await live(watched ? [a, b, watched] : [a, b], { surfaces, size, width, height, seed: `beds:${seed}`, alive: !!watched, options: { gatherings: 'never' } });
  const r = { a, b, seed, ms: 0, begun: false, winner: null, side: null, end: null, over: 0, deep: 0, frames: 0, left: 0, errors: 0, off: 0, still: [], stuckIn: [], slits: 0, aloft: 0, met: false, inside: 0, stays: 0, watching: 0 };
  try {
    const [x1, x2] = at ?? (on === 'floor' ? [500 + 300 * rnd(), 1000 + 300 * rnd()] : [560 + 200 * rnd(), 1050 + 300 * rnd()]);
    world.place(a, on === 'floor' ? 'floor' : 'top', x1); world.place(b, on === 'floor' ? 'floor' : 'top', x2);
    if (watched) world.place(watched, on === 'floor' ? 'floor' : 'top', on === 'floor' ? 200 + 1500 * rnd() : 470 + 980 * rnd());
    await world.play(200);
    const had = props.size, pair = [a, b].map(world.me), t0 = world.now, was = pair.map(() => ({ x: 0, up: 0, arm: 0, n: 0, in: 0 }));
    let D = null, n = 0, both = 0;
    world.runtime.on('drawn', now => {
      const sides = D?.beds?.sides, fights = sides && !D.result && D.endAt < Infinity && !D.decided && !D.stop;
      // Once it is decided: so high over the ground one of them gets, its pixels.
      const o = sides && !fights && D.beds.place.base.geom();
      if (o && duelOn() === D) for (const me of pair) if (me.alpha === 1) r.aloft = Math.max(r.aloft, (o.y - me.y + me.jump) / size);
      if (fights) {
        const { ground } = D.beds, boxes = ground.boxes(), breath = pair.some(me => /holds|goes to its bed/.test(D.f.get(me).doing));
        // Two blocks side by side with a slit in between that is too narrow for anybody.
        if (n % 6 === 0 && boxes.some(a => boxes.some(b => Math.abs(b.b - a.b) < 1 && b.l - a.r > 0.1 && b.l - a.r < 1.5 * size))) r.slits++;
        // Whoever stands still for longer than a second, with nothing going on in its hand either; and both of them.
        const still = pair.map((me, i) => {
          const q = was[i], up = me.y - me.jump, arm = typeof me.pose.armR === 'number' ? me.pose.armR : 0, is = !breath && me.alpha >= 0.5 && Math.abs(me.x - q.x) < 0.1 * me.s && Math.abs(up - q.up) < 0.1 * me.s;
          q.n = is && Math.abs(arm - q.arm) < 0.01 ? q.n + 1 : 0;
          if (q.n === 60) r.still.push([Math.round(now - t0), me.design.id.slice(5), D.f.get(me).doing]);
          Object.assign(q, { x: me.x, up, arm });
          // How deep it is in a block, without its arms: the smaller way out of it, its pixels. (Some frames of that are a cover that has just been put up beside it.)
          const w = me.shapes.normal.bw / 2 * me.s, low = ground.feet(me), tall = (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
          const deep = me.alpha < 0.5 || me.sink ? 0 : Math.max(0, ...boxes.map(o => Math.min(me.x + w - o.l, o.r - me.x + w, low + tall - o.b, o.t - low))) / me.s;
          q.in = deep > 2 ? q.in + 1 : 0;
          if (q.in === 6) r.stuckIn.push([Math.round(now - t0), me.design.id.slice(5), D.f.get(me).doing, Math.round(deep)]);
          return is;
        });
        both = still[0] && still[1] && was.every(q => q.n) ? both + 1 : 0;
        if (both === 30) r.still.push([Math.round(now - t0), 'both', pair.map(me => D.f.get(me).doing).join(' + ')]);
      }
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
      await each?.({ world, D, pair, t: world.now - t0 });
      // (With somebody else there they live on: then until both have something else to do than this duel.)
      if (D && !duelOn() && pair.every(me => me.idle || (watched && D.raw.get(me).n !== me.gen))) break;
      if (world.now - t0 > 90000) { r.end = 'never'; r.stuck = `${duelOn() ? 'in it' : 'over'}: ${pair.map(me => `${me.idle ? 'idle' : 'busy'} ${D?.f.get(me)?.doing} at ${Math.round(me.x)},${Math.round(me.jump)} ${me.anchor?.rest ?? '-'}`).join(' | ')} ${JSON.stringify(Object.keys(D?.result ?? {}))} ${JSON.stringify(D?.beds?.sides?.map(q => [q.state, q.b, Math.round(D.ground?.feet(q.me) ?? 0)]))}`; break; }
    }
    r.ms = Math.round(world.now - t0);
    const told = D?.beds?.told ?? [];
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
function read({ told }) {
  const all = what => told.filter(q => q.what === what), broken = all('broken'), hits = all('hits');
  // Each time somebody was at a block that takes long: whether it got through it before it was thrown out.
  const hard = [];
  let at = null;
  for (const q of told) {
    if (q.what === 'at the hard one' && !at) at = { who: q.who };
    else if (at && (q.what === 'mined' && q.of === 'obsidian' || q.what === 'interrupted' && q.who === at.who)) { hard.push(q.what === 'interrupted'); at = null; }
  }
  return { returns: all('back').length, first: broken[0]?.t ?? null, second: broken[1]?.t ?? null, lost: broken[0]?.who ?? null, hits: hits.length, far: hits.filter(q => q.gap > q.most + 1).length, misses: all('misses').length,
    raids: all('raid').length, raid: all('raid')[0]?.t ?? null, out: all('interrupted').length, screens: all('screen').length, overs: all('over').length, filled: all('filled').length, hard, how: all('ends')[0]?.how ?? '-', last: all('ends')[0]?.t ?? told.at(-1)?.t ?? 0 };
}
export function tellBeds(all) {
  const begun = all.filter(r => r.begun).map(r => ({ ...r, ...read(r) })), won = begun.filter(r => r.winner), at = (list, p) => [...list].sort((p, q) => p - q)[Math.floor(list.length * p)] ?? 0, by = f => JSON.stringify(begun.reduce((n, r) => (n[f(r)] = (n[f(r)] || 0) + 1, n), {})).replaceAll('"', '');
  const spread = list => [0.1, 0.25, 0.5, 0.75, 0.9].map(p => (at(list, p) / 1000).toFixed(0)).join('/'), mean = f => (begun.reduce((n, r) => n + f(r), 0) / Math.max(1, begun.length)).toFixed(1), sum = f => begun.reduce((n, r) => n + f(r), 0), had = key => begun.filter(r => r[key] !== null);
  const lost = won.filter(r => r.lost), hard = begun.flatMap(r => r.hard);
  console.log(`Beds: ${all.length} duels, ${begun.length} with beds. Decided after ${spread(begun.map(r => r.last))} s from the first bow (a tenth, a quarter, half, ...), all of it ${spread(begun.map(r => r.ms))}. Ends ${by(r => r.end)}, by ${by(r => r.how)}`);
  console.log(`  first bed gone in ${pct(had('first').length, begun.length)}, after ${spread(had('first').map(r => r.first))} s, 15 to 28 s ${pct(had('first').filter(r => r.first >= 15000 && r.first <= 28000).length, had('first').length)}; second in ${pct(had('second').length, begun.length)}, ${spread(had('second').map(r => r.second - r.first))} s later; first at a bed after ${spread(had('raid').map(r => r.raid))} s`);
  console.log(`  returns ${by(r => r.returns)}; won by the left one ${pct(won.filter(r => r.side === 'left').length, won.length)} of ${won.length}; whoever lost its bed first won ${pct(lost.filter(r => r.winner === r.lost).length, lost.length)} of ${lost.length}`);
  console.log(`  each has ${['raids', 'out', 'screens', 'overs', 'filled', 'hits', 'misses'].map(key => `${key} ${mean(r => r[key])}`).join(', ')}; hits from afar ${pct(sum(r => r.far), sum(r => r.hits))}; tries at what takes long ${hard.length}, thrown out ${pct(hard.filter(Boolean).length, hard.length)}`);
  console.log(`  still for long ${sum(r => r.still.length)} times in ${begun.filter(r => r.still.length).length}, in a block ${sum(r => r.stuckIn.length)} times in ${begun.filter(r => r.stuckIn.length).length}, over each other in ${pct(all.reduce((n, r) => n + r.over, 0), all.reduce((n, r) => n + r.frames, 0))} of the pictures, by a fifth or more in ${pct(all.reduce((n, r) => n + r.deep, 0), all.reduce((n, r) => n + r.frames, 0))}`);
  console.log(`  left behind ${all.filter(r => r.left > 0).length}, not standing ${all.filter(r => !r.stands).length}, errors ${all.filter(r => r.errors).length}, never over ${all.filter(r => r.end === 'never').length}, no thanks ${begun.filter(r => !r.met).length}, sent up too high at the end ${begun.filter(r => r.aloft > 50).length}`);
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
