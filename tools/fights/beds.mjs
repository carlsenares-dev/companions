// Duels of two player skins with their beds (engine/abilities/playerbedfight.js), without drawing them, and what can be counted in them: how
// long, how often one comes back, who wins, on which side, and with its bed gone first. The same numbers give the same fights.
//   node tools/fights/count.mjs --beds 200 [--from 0] [--on window] [--rules hits=3,raids.0=5000] [--say 3] [--watched bit]
// Every second one is the same two the other way round. say: so many of them are told step by step. watched: with that one there, too, anywhere on
// the same ground, which watches: does it stay out of the way?
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const S = 6, W = 1920, H = 1080;
const WINDOW = { id: 'top', kind: 'edge', x1: 420, x2: 1500, y: 520 };
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)} %` : '-');

// One of them to its end: { ... } or null when it was none.
export async function bedFight({ live, duelOn, props, overlap }, a, b, seed, { on = 'floor', size = S, width = W, height = H, surfaces = [WINDOW], at = null, each = null, watched = null } = {}) {
  const rnd = randomFrom(seedOf(`beds:${seed >> 1}`)), world = await live(watched ? [a, b, watched] : [a, b], { surfaces, size, width, height, seed: `beds:${seed}`, alive: !!watched, options: { gatherings: 'never' } });
  const r = { a, b, seed, ms: 0, begun: false, returns: 0, first: null, winner: null, side: null, end: null, over: 0, deep: 0, frames: 0, left: 0, errors: 0, hangs: [], off: 0, inside: 0, watching: 0 };
  try {
    const [x1, x2] = at ?? (on === 'floor' ? [500 + 300 * rnd(), 1000 + 300 * rnd()] : [560 + 200 * rnd(), 1050 + 300 * rnd()]);
    world.place(a, on === 'floor' ? 'floor' : 'top', x1); world.place(b, on === 'floor' ? 'floor' : 'top', x2);
    if (watched) world.place(watched, on === 'floor' ? 'floor' : 'top', on === 'floor' ? 200 + 1500 * rnd() : 470 + 980 * rnd());
    await world.play(200);
    const had = props.size, pair = [a, b].map(world.me), t0 = world.now;
    let D = null, n = 0;
    const still = pair.map(() => ({ up: 0, n: 0 }));
    world.runtime.on('drawn', now => {
      // Somebody who just hangs there in the air: longer than a leap takes to turn.
      if (D?.turn && !D.result) pair.forEach((me, i) => {
        if (me.anchor && !me.moving && Math.abs(me.y - (D.beds.place.base.geom()?.y ?? me.y)) > 2) r.off++;
        const q = still[i], up = me.jump / me.s, side = D.beds?.sides?.find(one => one.me === me);
        q.n = up > 4 && Math.abs(up - q.up) < 0.1 && me.alpha >= 0.5 && !/box/i.test(D.f.get(me).doing) && !side?.bed?.under.length && !D.f.get(me).heldBy ? q.n + 1 : 0;
        q.up = up;
        if (q.n === 14) r.hangs.push([Math.round(world.now - t0), me.design.id.slice(5), D.f.get(me).doing, Math.round(up)]);
      });
      if (watched && D?.turn && !D.result) {
        const me = world.me(watched), { place } = D.beds, q = place.base.geom();
        r.watching++;
        if (q && Math.abs(me.y - q.y) < 2 && me.jump < 2 * size && me.x > q.x1 + place.from && me.x < q.x1 + place.to) r.inside++;
      }
      if (!D || D.over || n % 3 || pair.some(me => D.f.get(me).heldBy)) return;
      const o = overlap(...pair, now);
      r.frames++;
      if (o.n >= 3) r.over++;
      if (o.share >= 0.2) r.deep++;
    });
    world.runtime.commands.startDuel(...pair);
    for (;;) {
      await world.frame();
      n++;
      D ??= duelOn();
      await each?.({ world, D, pair, t: world.now - t0 });
      if (D && !duelOn()) { const say = pair.map(me => `${me.idle ? 'idle' : 'busy'} ${D.raw.get(me).n}/${me.gen} ${Math.round(me.x)},${Math.round(me.y)},${Math.round(me.jump)} ${me.rot.toFixed(2)}`).join(' | '); if (n % 120 === 0) console.log(`after ${Math.round(world.now - t0)}: ${say} | sleeping ${pair.map(me => !!me.sleeping).join()} | ${[...props].map(p => p.kind).join()}`); if (world.now - t0 > 60000 && !r.key) { r.key = true; world.send({ type: 'key' }); console.log('a key'); } if (r.key && pair.every(me => me.idle && !me.sleeping)) { console.log(`up again ${Math.round(world.now - t0)}: ${say} | ${[...props].map(p => p.kind).join()}`); break; } }
      if (world.now - t0 > 90000) { r.end = 'never'; r.stuck = `${duelOn() ? 'in it' : 'over'}: ${pair.map(me => `${me.idle ? 'idle' : 'busy'} ${D?.f.get(me)?.doing} at ${Math.round(me.x)},${Math.round(me.jump)} ${me.anchor?.rest ?? '-'}`).join(' | ')} ${JSON.stringify(Object.keys(D?.result ?? {}))}`; break; }
    }
    r.ms = Math.round(world.now - t0);
    const told = D?.beds?.told ?? [];
    Object.assign(r, { begun: told.length > 0, told, returns: told.filter(q => q.what === 'back').length, first: told.find(q => q.what === 'broken')?.who ?? null });
    r.end ??= Object.keys(D.result ?? { none: 1 })[0]; r.winner = D.result?.winner?.design.id ?? null; r.side = r.winner && (r.winner === a ? 'left' : 'right');
    r.fought = Math.round(D.endAt < Infinity && told.length ? (told.at(-1).t) : 0);
    r.attacks = pair.map(me => D.f.get(me).moves.length);
    await world.play(4500);                                      // (what is left of a bed goes after a while)
    if (!watched) r.left = props.size - had;
    r.errors = world.errors.length;
    if (r.errors) r.error = String(world.errors[0]?.stack).split('\n').slice(0, 4).join(' | ');
    r.stands = !!watched || pair.every(me => me.alpha === 1 && !me.tint && !me.rot);      // (with somebody else there they live on)
  } finally { await world.close(); }
  return r;
}

export function tellBeds(all) {
  const begun = all.filter(r => r.begun), won = begun.filter(r => r.winner), at = (list, p) => [...list].sort((p, q) => p - q)[Math.floor(list.length * p)] ?? 0, by = f => begun.reduce((n, r) => (n[f(r)] = (n[f(r)] || 0) + 1, n), {});
  const seconds = [0.1, 0.5, 0.9, 0.999].map(p => at(begun.map(r => r.ms / 1000), p).toFixed(0)).join('/'), firsts = won.filter(r => r.first), count = what => (begun.reduce((n, r) => n + r.told.filter(q => q.what === what).length, 0) / Math.max(1, begun.length)).toFixed(2);
  console.log(`Beds: ${all.length} duels, ${begun.length} with beds. Seconds ${seconds}. Ends ${JSON.stringify(by(r => r.end))}. Returns ${JSON.stringify(by(r => r.returns))}, beds broken ${JSON.stringify(by(r => r.told.filter(q => q.what === 'broken').length))}.`);
  console.log(`  won by the left one ${pct(won.filter(r => r.side === 'left').length, won.length)} of ${won.length}; whoever lost its bed first won ${pct(firsts.filter(r => r.winner === r.first).length, firsts.length)} of ${firsts.length}; draws ${begun.filter(r => r.end === 'draw').length}, time up ${begun.filter(r => r.told.some(q => q.what === 'time up')).length}`);
  console.log(`  each has ${['cushion', 'parcel', 'burst', 'cracked', 'broken', 'raid', 'out', 'back', 'beaten'].map(what => `${what} ${count(what)}`).join(', ')}; attacks ${(begun.reduce((n, r) => n + r.attacks[0] + r.attacks[1], 0) / Math.max(1, begun.length)).toFixed(1)}`);
  console.log(`  over each other in ${pct(all.reduce((n, r) => n + r.over, 0), all.reduce((n, r) => n + r.frames, 0))} of the pictures, by a fifth or more in ${pct(all.reduce((n, r) => n + r.deep, 0), all.reduce((n, r) => n + r.frames, 0))}. Left behind ${all.filter(r => r.left > 0).length}, not standing ${all.filter(r => !r.stands).length}, hanging in the air ${all.reduce((n, r) => n + r.hangs.length, 0)}, somewhere else ${all.filter(r => r.off).length}, errors ${all.filter(r => r.errors).length}`);
  if (all.some(r => r.watching)) console.log(`  whoever watches stands among the beds in ${pct(all.reduce((n, r) => n + r.inside, 0), all.reduce((n, r) => n + r.watching, 0))} of the time, in ${all.filter(r => r.inside > 30).length} of ${begun.length} for longer than half a second`);
  for (const r of all.filter(r => r.hangs.length).slice(0, 12)) console.log(`~~ ${r.a} ${r.b} ${r.seed} ${JSON.stringify(r.hangs)}`);
  for (const r of all.filter(r => r.errors || r.left > 0 || !r.stands || r.end === 'never').slice(0, 10)) console.log(`!! ${r.a} ${r.b} ${r.seed} ${r.end} left ${r.left} stands ${r.stands} ${r.stuck ?? ''} ${r.error ?? ''}`);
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
    console.log(`@beds ${JSON.stringify({ ...more, told: told.map(q => `${Math.round(q.t / 100)}${q.who === a ? 'L' : q.who ? 'R' : ''} ${q.what}`).join() })}`);
  }
  tellBeds(all);
  console.log(`${Math.round((Date.now() - began) / 1000)} s`);
}
