import { spawnSync } from 'node:child_process';
const [pair, ...rest] = process.argv.slice(2);
const film = (mode, seeds, opts) => spawnSync(process.execPath, ['tools/fights/film.mjs', mode, pair, seeds, ...rest], opts);
let best;
for (let start = 1; start <= 81; start += 40) {
  const seeds = Array.from({ length: 40 }, (_, i) => i + start);
  const it = film('tell', seeds.join(','), { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (it.status !== 0) throw new Error(it.stderr + it.stdout.slice(-1600));
  for (const [, seed, json] of it.stdout.matchAll(/-(\d+) (\{"ms".*\})/g)) {
    const d = JSON.parse(json);
    if (!d.over || d.failed?.length || d.fault || !d.winner || !d.life?.length) continue;
    const won = d.life.includes(d.winner);
    const broken = [...d.beds.matchAll(/(skin-\w+) broken/g)].map(m => m[1]);
    if (!won && !(d.hp === 1 && broken.includes(d.winner))) continue;
    const score = (won ? 100 : 0) + (broken[0] === d.winner ? 30 : 0) + (d.ms < 48000 ? 10 : 0)
      + ['blast', 'leapt', 'pierced', 'hooked', 'ate', 'drank'].filter(what => d.beds.includes(what)).length;
    console.log('@candidate', seed, d.life, d.winner, d.hp, score);
    if (!best || score > best.score) best = { seed, score, d, won };
  }
  if (best?.won) break;
}
if (!best) throw new Error('No last life that won or left the winner a single hit');
console.log('@chosen', best.seed, best.d.winner, best.d.beds);
process.exitCode = film('film', best.seed, { stdio: 'inherit' }).status ?? 1;
