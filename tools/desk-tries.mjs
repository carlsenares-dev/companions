// Plays a few fights of a player skin on the desk, and shows those in which it made the most of what it had with it: pages of pictures, and a film.
//   node tools/desk-tries.mjs <who,whom> <what it has> <how many to try> <how many to show>
import { spawnSync } from 'node:child_process';
const [ids, extra, tries, shown] = process.argv.slice(2), MORE = { encoding: 'utf8', maxBuffer: 1 << 30 };
const run = (what, seeds, ...more) => spawnSync(process.execPath, ['tools/fights/film.mjs', what, ids, seeds.join(), '--extra', extra, ...more], MORE);
const { stdout, stderr } = run('tell', Array.from({ length: Number(tries) }, (_, i) => i + 1));
console.log(stdout, stderr.slice(0, 1500));
const told = stdout.split('\n').map(l => l.match(/-(\d+) (\{.*\})$/)).filter(Boolean).map(([, seed, text]) => ({ seed, ...JSON.parse(text) }));
// (Best where it wins with it, and not too long.)
const good = told.filter(t => t.over && t.had?.some(h => h.used)).sort((a, b) => (b.winner === ids.split(',')[0]) - (a.winner === ids.split(',')[0]) || a.ms - b.ms).slice(0, Number(shown));
console.log('shown:', good.map(t => t.seed).join() || 'none');
if (good.length) for (const [what, ...more] of [['strip', '--every', '200'], ['film', '--close', '1100']]) { const r = run(what, good.map(t => t.seed), ...more); console.log(r.stdout, r.stderr.slice(0, 1500)); }
process.exitCode = good.length ? 0 : 1;
