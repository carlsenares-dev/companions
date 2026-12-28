// Tells what happens in the fights of two, over many seeds, and films the two in which most of the weapons are seen.
import { spawnSync } from 'node:child_process';
const [ids, seeds] = process.argv.slice(2), WEAPONS = ['mace', 'bow', 'rod', 'blocks'], from = [...Array(Number(seeds)).keys()].map(i => i + 1).join(',');
const run = (...args) => spawnSync(process.execPath, ['tools/fights/film.mjs', ...args], { encoding: 'utf8', maxBuffer: 1 << 30 });
const told = run('tell', ids, from), fights = [...told.stdout.matchAll(/^(\S+)-(\d+) (\{.*\})$/gm)].map(([, , seed, text]) => ({ seed, ...JSON.parse(text) }));
console.log(told.stderr);
for (const f of fights) { f.kinds = new Set(Object.values(f.did).join().split(',').filter(m => WEAPONS.includes(m))); console.log(`SEED ${f.seed} ${f.ms} ${f.winner} ${JSON.stringify(f.did)}`); }
const seen = new Set(), picked = [];
for (let i = 0; i < 2; i++) {
  const left = fights.filter(f => !picked.includes(f)), worth = f => [...f.kinds].filter(k => !seen.has(k)).reduce((n, k) => n + (k === 'mace' ? 25 : 10), 0) + f.kinds.size;
  const best = left.sort((a, b) => worth(b) - worth(a) || a.ms - b.ms)[0];
  picked.push(best); for (const k of best.kinds) seen.add(k);
}
for (const f of picked) { console.log(`PICKED ${ids} ${f.seed}: ${[...f.kinds].join(', ')}`); const r = run('film', ids, f.seed, '--close', '1400'); console.log(r.stdout, r.stderr); }
