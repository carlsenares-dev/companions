// node tools/modes-sum.mjs run*.log    (or pipe the MODE lines to stdin)
// One complete mode or all four. Pool seeds before judging rates.
import { readFileSync } from 'node:fs';
import { add, hour, print, problems, totals, starved, longWaits } from './lib/mode-table.mjs';
const seen = new Set(), groups = new Map(), failures = [];
const args = process.argv.slice(2);
for (const path of args.length ? args : [0]) {
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const json = line.match(/MODE (\{"mode":.*\})\s*$/)?.[1];
    if (!json) continue;
    const { mode, n, cast, seed, row, people: sample } = JSON.parse(json);
    const key = [mode, n, cast, seed].join('/');
    if (seen.has(key)) throw Error('duplicate ' + key);
    seen.add(key);
    if (!groups.has(mode)) groups.set(mode, { sizes: new Map(), people: Object.create(null) });
    const { sizes, people } = groups.get(mode);
    sizes.set(n, add(sizes.get(n) ?? totals(), row));
    for (const [id, person] of Object.entries(sample)) {
      if (people[id]) add(people[id], person);
      else people[id] = person;
    }
  }
}
if (!seen.size) throw Error('no MODE rows');
const comparisons = [...groups.values()].reduce((n, group) => n + Object.keys(group.people).length, 0);
for (const [mode, { sizes, people }] of groups) {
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
  if (mode === 'relaxed' || mode === 'ambient') {
    for (const [id, { starts, refused }] of Object.entries(all.ownTrips).sort()) {
      if (refused > starts / 4) console.log('REFUSED', mode, id, refused, 'of', starts);
    }
    if (!all.far || (mode === 'ambient' ? all.allowedFar : Math.abs(all.allowedFar - all.far / 4) > 4 * Math.sqrt(all.far * 3 / 16)))
      failures.push(mode + ' far draws');
  } else {
    // Same casts and seeds, five hours at each cast size, before quiet trips.
    const baseline = mode === 'lively' ? 8440 : 10489;
    const count = Object.values(all.trips).reduce((a, b) => a + b);
    if (Math.abs(count - baseline) > .15 * baseline) failures.push(mode + ' trip count outside 15%');
  }
  if (!all.beds || !all.snow || !all.cuts) failures.push(mode + ' missing pocket beds, snow or interruptions');
  const waits = starved(people, comparisons);
  const report = new Set([...waits, ...longWaits(people)]);
  for (const [id, p] of Object.entries(people)) {
    if (report.has(id) || (!p.starts && p.odds)) console.log('WAIT', mode, id, 'seconds', p.longest / 1000,
      'starts', p.starts, 'expected', p.expected.toFixed(2), 'worst gap probability', Math.exp(-p.longestOdds).toPrecision(3));
  }
  for (const id of waits) failures.push(mode + ' long wait for ' + id);
}
if (failures.length) throw Error(failures.join(', '));
