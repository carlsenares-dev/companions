// Duels by chance, without drawing them, and how far away the other one is at every blow. The same numbers give the same duels.
//   node tools/fights/reach.mjs --skins 200                two companions made from player skins
//   node tools/fights/reach.mjs --clawd 200                Clawd against six others: a duck, a slow heavy one, one that flies, a small one, two very wide ones
//   node tools/fights/reach.mjs --near 200                 pairs by chance of all who fight up close
//   node tools/fights/reach.mjs --attack bident,pinch      48 duels each, other special moves switched off (--attack all for the list)
//   node tools/fights/reach.mjs --skins 200 --part 2 --of 4
//   node tools/fights/reach.mjs --tell a.log b.log         what several of these found, together (--far 11: each blow from further away than that)
// Every duel is printed as a line of its own ("@reach {...}"), what they come to at the end.
import { readFileSync } from 'node:fs';
import { targets, selected } from './targets.mjs';

const args = process.argv.slice(2), option = (name, or) => Number(args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : or);
const AGAINST = ['duck', 'capybara', 'bee', 'voxel', 'ferris', 'loose-shadow'];
const WEAPONS = ['mace', 'bow', 'rod', 'blocks'];               // of a player skin: each says itself from where it strikes
const strikes = a => a.close && !a.reach && !WEAPONS.includes(a.id) && a.way !== 'block';
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)} %` : '-'), at = (list, p) => [...list].sort((a, b) => a - b)[Math.floor(list.length * p)] ?? '-';
const byMost = (list, f) => Object.entries(list.reduce((n, x) => (n[f(x)] = (n[f(x)] || 0) + 1, n), {})).sort((a, b) => b[1] - a[1]);

function tell(every) {
  const named = every.filter(r => Object.hasOwn(targets, r.kind));
  if (named.length) console.log('attack duels blows later missed >11 >20 (later only) | all missed >11 >20 | connected/attempts seconds left right wins by opponent');
  for (const name of new Set(named.map(r => r.kind))) {
    const [id, move = 'own'] = targets[name], rows = named.filter(r => r.kind === name);
    const attacks = rows.flatMap(r => r.attacks.filter(a => a.by === id && a.id === move && !a.plain));
    // killMite after a blow is the end of that blow. Count a throw if it's the first blow, too.
    const blows = attacks.flatMap(a => a.blows.map((b, i) => ({ ...b, i })).filter(b => !b.i || b.kind === 'blow'));
    const later = blows.filter(b => b.i), counts = bs => [bs.filter(b => !b.contact).length, ...[11, 20].map(n => bs.filter(b => b.gap > n).length)];
    const opponent = r => r.a === id ? r.b : r.a;
    const wins = [...new Set(rows.map(opponent))].map(foe => {
      const vs = rows.filter(r => opponent(r) === foe);
      return `${foe}=${vs.filter(r => [r.a, r.b][r.winner] === id).length}/${vs.length}`;
    });
    console.log('@attack', name, rows.length, blows.length, later.length, ...counts(later), '|', ...counts(blows), '|',
      `${attacks.filter(a => a.lands).length}/${attacks.length}`, (rows.reduce((s, r) => s + r.ms, 0) / rows.length / 1000).toFixed(2),
      ...[0, 1].map(i => rows.filter(r => r.winner === i).length), ...wins);
  }
  for (const kind of new Set(every.map(r => r.kind))) {
    const all = every.filter(r => r.kind === kind), attacks = all.flatMap(r => r.attacks), close = attacks.filter(a => a.close), s = all.map(r => r.ms / 1000);
    // (Whoever is held by the attack goes where that puts it, and what lies there beaten is no longer struck at.)
    const free = list => list.flatMap(a => a.blows.filter((b, i) => (b.kind === 'blow' || !i) && !b.held && !b.down && b.seen).map((b, i) => ({ ...b, a, n: a.blows.indexOf(b) })));
    const blows = free(attacks.filter(strikes)), far = (list, n) => list.filter(b => b.gap > n).length;
    const wins = byMost(all, r => (r.winner === null ? r.end : r.winner === 0 ? 'the left one' : 'the right one'));
    console.log(`\n${kind}: ${all.length} duels, ${all.reduce((n, r) => n + r.errors, 0)} errors. Seconds ${[0.1, 0.5, 0.9].map(p => at(s, p).toFixed(1)).join('/')}, on average ${(s.reduce((a, b) => a + b, 0) / all.length).toFixed(2)}. ${wins.map(([w, n]) => `${w} ${pct(n, all.length)}`).join(', ')}`);
    console.log(`  Attacks ${(attacks.length / all.length).toFixed(1)} a duel, ${pct(attacks.filter(a => a.lands).length, attacks.length)} land; up close ${close.length}, ${pct(close.filter(a => a.lands).length, close.length)} land, ${close.filter(a => a.broken).length} broken off, ${close.filter(a => !a.broken && !a.blows.length).length} others without a blow`);
    console.log(`  Blows up close (without those that reach further, the weapons of a skin, and what comes down on cushions held up against it): ${blows.length}; more than 11 away ${far(blows, 11)} (${pct(far(blows, 11), blows.length)}), more than 20 ${far(blows, 20)} (${pct(far(blows, 20), blows.length)}); duels with one from more than 11 ${all.filter(r => far(free(r.attacks.filter(strikes)), 11)).length}, 20 ${all.filter(r => far(free(r.attacks.filter(strikes)), 20)).length}`);
    const why = b => (b.lands && !b.was ? 'lands' : b.was ? `once more after it ${b.was}` : b.a.fate === 'out' ? `goes past: ${b.a.way}` : `meant to land, the other one: ${b.foe}`);
    for (const [name, some] of [['own attacks', blows.filter(b => !b.a.plain)], ['plain blows', blows.filter(b => b.a.plain)]]) for (const [what, n] of byMost(some, why).slice(0, 12)) {
      const l = some.filter(b => why(b) === what), airs = l.map(b => b.near).filter(v => v !== null);
      console.log(`    ${name}, ${what}: ${n}, apart ${[0.1, 0.5, 0.9, 0.999].map(p => at(l.map(b => b.gap), p)).join('/')}, nearest as drawn ${[0.1, 0.5, 0.9, 0.999].map(p => at(airs, p)).join('/')} (${l.length - airs.length} over or under), more than 11: ${far(l, 11)}, 20: ${far(l, 20)}`);
    }
    // For each move, and for its blows after the first.
    for (const [id] of byMost(close, a => a.id === 'own' ? `own of ${a.by}` : a.id)) {
      const its = close.filter(a => (a.id === 'own' ? `own of ${a.by}` : a.id) === id), b = free(its), later = b.filter(q => q.n > 0);
      console.log(`  @move ${id}${its[0].reach ? ` (reaches ${its[0].reach})` : ''}: ${its.length} attacks, ${pct(its.filter(a => a.lands).length, its.length)} land, ${b.length} blows, more than 11 away ${far(b, 11)}, 20 ${far(b, 20)}; later ones ${later.length}, landed ${later.filter(q => q.lands).length} (the first to land ${later.filter(q => q.lands && q.was !== 'hit').length})`);
    }
  }
  if (option('far', 0)) for (const r of every) for (const a of r.attacks) if (strikes(a)) for (const b of a.blows) if (b.gap > option('far', 0) && !b.held && !b.down && b.seen) console.log('far', JSON.stringify({ duel: `${r.a} ${r.b} ${r.k}`, ...a, blows: undefined, blow: b, n: a.blows.indexOf(b) }));
  for (const r of every.filter(r => r.errors || r.end === 'never').slice(0, 12)) console.log('!!', r.a, r.b, r.k, r.end, r.error ?? '');
}

if (args[0] === '--tell') tell(args.slice(1).filter(f => f.endsWith('.log')).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(l => l.includes('@reach {')).map(l => JSON.parse(l.slice(l.indexOf('@reach ') + 7)))));
else {
  const { live, designs, ids } = await import('../lib/live.mjs');         // (first: it brings what stands for a page)
  const [{ watcher }, { loadAbilities }, { TEST_SKINS }, { testDesign }, { rangeOf }, { randomFrom, seedOf }] = await Promise.all(['./blow-watch.mjs', '../../engine/abilities.js', '../skin/test-skins.mjs', '../skin/test-design.mjs', '../../engine/fights.js', '../../preview/gallery/random.js'].map(f => import(f)));
  const skins = Object.keys(TEST_SKINS).map(testDesign), jobs = [], all = [], began = Date.now(), most = option('minutes', 9) * 60000;
  for (const design of skins) designs[design.id] = design;
  await loadAbilities(designs);
  const { attackMoves } = await import('../../engine/catalog.js');
  if (args.includes('--attack')) for (const name of selected(args[args.indexOf('--attack') + 1])) {
    const [id] = targets[name], opponents = [...AGAINST.slice(0, 4), 'loose-shadow', 'skin-gardener'];
    for (let k = 0; k < option('duels', 48); k++) {
      const pair = [id, opponents[(k >> 1) % opponents.length]];
      jobs.push([name, ...(k % 2 ? pair.reverse() : pair), k]);
    }
  }
  for (let k = 0; k < option('skins', 0); k++) { const i = (k >> 1) % skins.length, pair = [skins[i].id, skins[(i + 1 + Math.floor((k >> 1) / skins.length) % (skins.length - 1)) % skins.length].id]; jobs.push(['skins', ...(k % 2 ? pair.reverse() : pair), k]); }
  for (let k = 0; k < option('clawd', 0); k++) { const pair = ['clawd', AGAINST[(k >> 1) % AGAINST.length]]; jobs.push(['clawd', ...(k % 2 ? pair.reverse() : pair), k]); }
  const rnd = randomFrom(seedOf('near')), near = ids.filter(id => rangeOf({ design: designs[id] }) === 'near');
  for (let k = 0; k < option('near', 0); k++) { const a = near[k % near.length]; let b; do b = near[Math.floor(rnd() * near.length)]; while (b === a); jobs.push(['near', ...(k % 2 ? [a, b] : [b, a]), k]); }
  const S = 6, desk = { width: 1920, height: 1080, size: S, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1620, y: 560 }] };
  for (const [kind, a, b, k] of jobs.filter((_, i) => i % option('of', 1) === option('part', 1) - 1)) {
    if (Date.now() - began > most) { console.log(`Out of time after ${all.length}`); process.exitCode = 1; break; }
    const world = await live([a, b], { ...desk, seed: `${a}:${b}:${k}`, options: { gatherings: 'never' } });
    try {
      const [id, move] = targets[kind] ?? [];
      if (move) {
        const moves = attackMoves(designs[id]);
        if (!moves.some(m => m.move.id === move)) throw new Error(`${id} has no ${move}`);
        world.runtime.forNow(id, { does: Object.fromEntries(moves.map(m => [m.id, m.move.id === move])) });
      }
      const on = (id ? Math.floor(k / 12) % 2 : k % 4 < 2) ? 'floor' : 'window';
      world.place(a, on, 760); world.place(b, on, 1130);
      await world.play(300);
      const pair = [world.me(a), world.me(b)], t0 = world.now, watch = watcher();
      world.runtime.commands.startDuel(...pair);
      let end = null;
      for (;;) {
        await world.frame();
        watch.frame();
        const age = world.now - t0;
        if (watch.result() && !end) end = age;
        if ((age > 1500 && pair.every(me => me.idle)) || age > 90000) break;
      }
      const result = watch.result(), r = { kind, a, b, k, on, ms: Math.round((end ?? 90000) - watch.begun()), end: Object.keys(result ?? { never: 1 })[0], winner: result?.winner ? pair.indexOf(result.winner) : null, errors: world.errors.length, attacks: watch.attacks() };
      if (r.errors) r.error = String(world.errors[0]?.stack).split('\n').slice(0, 4).join(' | ');
      all.push(r);
      console.log(`@reach ${JSON.stringify(r)}`);
    } finally { await world.close(); }
  }
  tell(all);
  console.log(`${Math.round((Date.now() - began) / 1000)} s`);
}
