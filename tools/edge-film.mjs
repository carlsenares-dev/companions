// Films the duel with beds that shows the most: node tools/edge-film.mjs <pair> <seeds> <how many> <what film.mjs takes besides>
// With --told <file> it only says how it would choose among those told there.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const [pair, seeds, many, ...rest] = process.argv.slice(2);
const window = rest.some(arg => arg.startsWith('browser:'));
export function worth(d) {
  const all = (d.beds ?? '').split(' | ').map(e => { const [, at, who, what] = /^([\d.]+) (?:(skin-\w+) )?(.*)$/.exec(e) ?? []; return { at: +at, who, what }; }), n = (what, who) => all.filter(e => e.what === what && (!who || e.who === who)).length;
  const broken = all.filter(e => e.what === 'broken'), backs = n('back'), sec = d.ms / 1000, kinds = new Set(all.map(e => e.what)).size;
  // (Something hard that didn't work at first and then did: whoever was thrown out of it, and that bed went later.)
  const hard = all.filter(e => e.what === 'at the hard one'), again = broken.some(b => hard.some(h => h.who !== b.who && h.at < b.at && all.some(c => c.what === 'interrupted' && c.who === h.who && c.at > h.at && c.at < b.at)));
  if (!d.over || d.failed?.length || !broken.length) return { score: -99 };
  const turned = broken[0].who === d.winner;
  const mix = [n('arrived'), n('ate'), n('pierced') + n('hooked'), n('blast'), n('fire ball'), n('leapt')].filter(Boolean).length;
  const fire = n('leapt') || d.wood;
  const score = (window ? 1000 : (n('burns') ? 2000 : 0) + (fire ? 1000 : 0) + mix * 30) + (n('arrived') ? 8 : 0) + (n('ate') ? 5 : 0) + (n('hooked') || n('pierced') ? 5 : 0) + broken.length * 4 + (backs >= 2 && backs <= 4 ? 3 : backs === 1 ? 1 : 0) + (again ? 5 : hard.length ? 1 : 0) + (sec >= 30 && sec <= 48 ? 3 : sec > 54 ? -4 : 0) + (turned ? 2 : 0) + (broken[0].at > 13 && broken[0].at < 30 ? 1 : 0) + Math.min(n('filled'), 1) * 2 + Math.min(n('over'), 1) * 2 + Math.min(n('screen'), 2) + (n('blast') ? 6 : 0) + (n('ball at a cover') ? 4 : 0) + (n('burns') ? 5 : 0) + (n('leapt') ? 8 : 0) + (n('knocked back') ? 2 : 0) + (n('rode the blast') ? 2 : 0) + kinds * 0.2;
  return { score: Math.round(score * 10) / 10, sec, mix, saved: n('saved'), fell: n('fell'), broken: broken.map(b => `${b.at} ${b.who}`), backs, hard: hard.length, again, turned, blast: n('blast'), ball: n('fire ball'), wood: d.wood, burns: n('burns'), leapt: n('leapt'), filled: n('filled'), over: n('over') };
}
const read = text => [...text.matchAll(/-(\d+) (\{"ms".*\})/g)].map(([, seed, it]) => ({ seed, d: JSON.parse(it) })).map(({ seed, d }) => ({ seed, d, ...worth(d) })).sort((a, b) => b.score - a.score);
let told;
if (process.argv.includes('--told')) told = readFileSync(process.argv.at(-1), 'utf8');
else {
  const it = spawnSync(process.execPath, ['tools/fights/film.mjs', 'tell', pair, seeds, ...rest], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (it.status) process.exitCode = 1; told = it.stdout; process.stderr.write(it.stderr ?? '');
}
const list = read(told);
for (const { d, ...it } of list) console.log('@worth', JSON.stringify(it));
if (window) list.sort((a, b) => Number(!!b.blast) - Number(!!a.blast) || Math.abs(+a.seed - 12) - Math.abs(+b.seed - 12));
const best = list.filter(it => it.score > 0).slice(0, +many);
for (const { seed, d } of best) console.log('@told', seed, d.winner, d.beds);
if (!best.length) { console.log(told.slice(-2000)); process.exitCode = 1; }
if (!process.argv.includes('--told') && best.length) process.exitCode = spawnSync(process.execPath, ['tools/fights/film.mjs', 'film', pair, best.map(it => it.seed).join(','), ...rest], { stdio: 'inherit' }).status ?? 1;
