// Duels of two player skins, without drawing them: where the other one is when a sword comes down, and which move settles it.
//   node tools/fights/reach.mjs 200 [--from 0] [--beds 1]        every second two on the floor, the others on a window
const args = process.argv.slice(2), option = (name, or) => Number(args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : or);
const { live, designs } = await import('../lib/live.mjs');               // (first: it brings what stands for a page)
const [{ overlap }, { duelOn }, { props }, { loadAbilities }, { TEST_SKINS }, { testDesign }, { DRAWN }, { bedFight }, { watcher }] = await Promise.all(['./squares.mjs', '../../engine/duel.js', '../../engine/stage.js', '../../engine/abilities.js',
  '../skin/test-skins.mjs', '../skin/test-design.mjs', '../../engine/abilities/playerfight.js', './beds.mjs', './reach-watch.mjs'].map(f => import(f)));
const skins = Object.keys(TEST_SKINS).map(testDesign), n = Number(args[0]), from = option('from', 0), all = [], began = Date.now();
for (const design of skins) designs[design.id] = design;
await loadAbilities(designs);
DRAWN.beds = !!option('beds', 0);
for (let k = from; k < from + n; k++) {
  if (Date.now() - began > 9 * 60000) { console.log(`Out of time after ${all.length} of ${n}`); break; }
  const pair = [skins[(k >> 1) % skins.length].id, skins[((k >> 1) + 1 + Math.floor((k >> 1) / skins.length) % (skins.length - 1)) % skins.length].id], [a, b] = k % 2 ? [...pair].reverse() : pair;
  let watch = null, at = 0;
  const r = await bedFight({ live, duelOn, props, overlap }, a, b, k, { on: k % 4 < 2 ? 'floor' : 'window', each({ pair, t }) { at = t; watch ??= watcher(pair, () => at); watch.frame(); } });
  const told = { a, b, k, ms: r.ms, errors: r.errors, ...watch.told() };
  all.push(told);
  console.log(`@reach ${JSON.stringify(told)}`);
}
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(0)} %` : '-'), at = (list, p) => [...list].sort((a, b) => a - b)[Math.floor(list.length * p)] ?? '-', by = (list, f) => Object.entries(list.reduce((n, x) => (n[f(x)] = (n[f(x)] || 0) + 1, n), {})).sort((a, b) => b[1] - a[1]);
const chops = all.flatMap(r => r.chops), swords = all.flatMap(r => r.attacks).filter(a => a.id === 'sword');
console.log(`${all.length} duels ${DRAWN.beds ? 'with' : 'without'} beds, ${swords.length} attacks with the sword, ${chops.length} chops, ${all.reduce((n, r) => n + r.errors, 0)} errors`);
const why = c => (c.hit ? 'lands' : c.before === 'hit' ? 'once more after a hit' : c.n > 1 ? 'once more after a miss' : c.fate === 'out' ? `it got away: ${c.way}` : 'meant to land and doesn\'t');
for (const [what] of by(chops, why)) {
  const some = chops.filter(c => why(c) === what), gaps = some.map(c => c.gap), tips = some.map(c => c.tip).filter(v => v !== null);
  console.log(`  ${what}: ${some.length} (${pct(some.length, chops.length)}), apart ${[0.1, 0.5, 0.9, 0.999].map(p => at(gaps, p)).join('/')}, more than 11: ${pct(gaps.filter(v => v > 11).length, gaps.length)}, 20: ${pct(gaps.filter(v => v > 20).length, gaps.length)}, 40: ${pct(gaps.filter(v => v > 40).length, gaps.length)}; from the point ${[0.1, 0.5, 0.9, 0.999].map(p => at(tips, p)).join('/')}`);
  console.log(`    the other one: ${by(some, c => `${String(c.foe).replace(/^(quick|big): /, '').replace(/, .*/, '')}${c.does ? ` (${c.does})` : ''}`).slice(0, 8).map(([w, n]) => `${w} ${n}`).join(', ')}`);
}
console.log(`  duels with a chop at somebody more than 11 away: ${all.filter(r => r.chops.some(c => c.gap > 11)).length}, more than 20: ${all.filter(r => r.chops.some(c => c.gap > 20)).length}`);
const attacks = all.flatMap(r => r.attacks), settled = all.filter(r => r.last);
console.log(`Settled by a blow: ${settled.length} of ${all.length} (${by(all, r => r.end).map(q => q.join(' ')).join(', ')})`);
console.log(`  the last one: ${by(settled, r => r.last.id).map(([id, n]) => `${id} ${n} (${pct(n, settled.length)})`).join(', ')}`);
console.log(`  drawn as: ${by(settled, r => r.last.how || 'plain').map(q => q.join(' ')).join(', ')}`);
for (const [name, some] of [['all', attacks], ['those meant to settle it', attacks.filter(a => a.final)], ['big', attacks.filter(a => a.how === 'big')]]) console.log(`  ${name}: ${some.length}. ${by(some, a => a.id).map(([id, n]) => { const its = some.filter(a => a.id === id), away = its.filter(a => a.at > 11); return `${id} ${n} (${pct(n, some.length)}, lands ${pct(its.filter(a => a.hit).length, n)}, first blow at ${at(its.filter(a => a.at !== undefined).map(a => a.at), 0.5)})`; }).join(', ')}`);
