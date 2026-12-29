// node tools/modes-sum.mjs run*.log    (or pipe the MODE lines to stdin)
// One complete mode or all four. Pool seeds before judging rates.
import { readFileSync } from 'node:fs';
import { add, hour, print, problems, totals, starved, longWaits } from './lib/mode-table.mjs';
const seen = new Set(), groups = new Map(), casts = new Map(), failures = [];
const args = process.argv.slice(2);
for (const path of args.length ? args : [0]) {
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const json = line.match(/MODE (\{"mode":.*\})\s*$/)?.[1];
    if (!json) continue;
    const { mode, n, cast, seed, row, people } = JSON.parse(json);
    const key = [mode, n, cast, seed].join('/');
    if (seen.has(key)) throw Error('duplicate ' + key);
    seen.add(key);
    if (!groups.has(mode)) groups.set(mode, new Map());
    const sizes = groups.get(mode);
    sizes.set(n, add(sizes.get(n) ?? totals(), row));
    const name = [mode, n, cast].join('/');
    if (!casts.has(name)) casts.set(name, structuredClone(people));
    else add(casts.get(name), people);
  }
}
if (!seen.size) throw Error('no MODE rows');
for (const [mode, sizes] of groups) {
  const all = totals();
  for (const n of [2, 4, 6, 12]) {
    const row = sizes.get(n), label = mode + '/' + n;
    if (row?.ms !== 5 * hour) failures.push(label + ' incomplete');
    if (!row) continue;
    print(label, row);
    add(all, row);
    for (const fault of problems(mode, n, row)) failures.push(label + ' ' + fault);
  }
  print(mode, all);
  if (!all.beds || !all.snow || !all.cuts) failures.push(mode + ' missing pocket beds, snow or interruptions');
}
for (const [name, people] of casts) {
  const waits = starved(people);
  if (waits.length || longWaits(people).length) {
    for (const [id, p] of Object.entries(people)) console.log('WAIT', name, id, 'seconds', p.longest / 1000,
      'starts', p.starts, 'expected', p.expected.toFixed(2), 'worst gap probability', Math.exp(-p.longestOdds).toPrecision(3));
  }
  for (const id of waits) failures.push(name + ' long wait for ' + id);
}
if (failures.length) throw Error(failures.join(', '));
