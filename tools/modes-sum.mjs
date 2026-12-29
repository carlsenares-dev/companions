// node tools/modes-sum.mjs run*.log    (or pipe the MODE lines to stdin)
// One complete mode or all four. Pool seeds before judging rates.
import { readFileSync } from 'node:fs';
import { add, hour, print, problems, sum, totals, starved, longWaits } from './lib/mode-table.mjs';
const seen = new Set(), groups = new Map(), failures = [];
const ambient12 = [totals(), totals()];
const args = process.argv.slice(2);
let day;
for (const path of args.length ? args : [0]) {
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const json = line.match(/MODE (\{"mode":.*\})\s*$/)?.[1];
    if (!json) continue;
    const { mode, n, cast, seed, row, people: sample, games, looks, arrival } = JSON.parse(json);
    day ??= !!arrival;
    if (day !== !!arrival) throw Error('mixed day and ordinary samples');
    const key = [mode, n, cast, seed].join('/');
    if (day && (![4, 6, 12].includes(n) || !Object.values(looks).some(o => o.mode !== mode) ||
        !Number.isFinite(arrival.at) || !row.snow || row.ms > 80 * 60000 || !row.meetings)) throw Error('incomplete sample ' + key);
    if (seen.has(key)) throw Error('duplicate ' + key);
    seen.add(key);
    if (!groups.has(mode)) groups.set(mode, { sizes: new Map(), people: Object.create(null) });
    const group = groups.get(mode);
    const { sizes, people } = group;
    if (cast === 'games') for (const [kind, { gap, ...sample }] of Object.entries(games)) {
      if (![sample.longest, sample.due, sample.held, sample.expected].every(Number.isFinite) ||
          sample.longest < 0 || sample.longest > sample.eligible || sample.held < 0 || sample.held > sample.due || sample.due > sample.eligible)
        throw Error('invalid clock for ' + key + '/' + kind);
      group.games ??= {};
      const total = add(group.games[kind] ??= {}, sample);
      if (gap != null) total.gap = Math.min(total.gap ?? Infinity, gap);
    }
    sizes.set(n, add(sizes.get(n) ?? totals(), row));
    if (mode === 'ambient' && n === 12) add(ambient12[seed >= 17 ? 1 : 0], row);
    for (const [id, person] of Object.entries(sample)) {
      if (people[id]) add(people[id], person);
      else people[id] = person;
    }
  }
}
if (!seen.size) throw Error('no MODE rows');
const comparisons = [...groups.values()].reduce((n, group) => n + Object.keys(group.people).length, 0);
for (const [mode, { sizes, people, games }] of groups) {
  const all = totals();
  if (games || day) {
    for (const n of [4, 6, 12]) {
      const row = sizes.get(n), label = mode + '/' + n;
      if (row?.ms !== (day ? 8 * hour : 400 * 60000)) failures.push(label + ' incomplete');
      if (!row) continue;
      if (day) print(label, row);
      add(all, row);
    }
    // Individual repeats, signals and sizes were checked against each
    // actor on the mixed screen. Pool starts against their actual chances.
    if (day) {
      for (const id of starved(people, comparisons)) failures.push(mode + ' long wait for ' + id);
      if (mode === 'relaxed' && sizes.get(4)?.meetings.begun < 16) failures.push(mode + '/4 under two meetings per hour');
      if (!games && mode !== 'ambient') failures.push(mode + ' missing clocks');
    }
    for (const [kind, g] of Object.entries(games ?? {})) {
      console.log(mode, kind, 'eligible min', g.eligible / 60000, 'tries', g.tries, 'visible', g.starts,
        'no room', g.noRoom, 'due ms', g.due, 'gap alone ms', g.held,
        'expected', g.expected.toFixed(2), 'max wait ms', g.longest, 'min gap ms', g.gap);
      const tolerance = mode === 'wild' ? .25 : .15;
      if (!g.expected || Math.abs(g.starts - g.expected) > tolerance * g.expected) failures.push(mode + ' ' + kind + ' frequency');
    }
    print(mode, all);
    for (const issue of problems(day ? null : mode, 0, all)) failures.push(mode + ' ' + issue);
    continue;
  }
  for (const n of [2, 4, 6, 12]) {
    const row = sizes.get(n), label = mode + '/' + n;
    const extended = mode === 'ambient' && n === 12 && row?.ms === 10 * hour;
    if (extended) {
      for (const [i, batch] of ambient12.entries()) {
        if (batch.ms !== 5 * hour) failures.push(label + ' incomplete seed group');
        console.log(label, i ? 'extra seeds' : 'original seeds', 'starts', sum(batch.starts) - batch.fallbacks,
          'expected', batch.expected.toFixed(2));
      }
    }
    if (!extended && row?.ms !== 5 * hour) failures.push(label + ' incomplete');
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
    // Ambient may reject every long way on size alone, before the far roll.
    if (mode === 'ambient' ? all.allowedFar : !all.far || Math.abs(all.allowedFar - all.far / 4) > 4 * Math.sqrt(all.far * 3 / 16))
      failures.push(mode + ' far draws');
  } else {
    // Same casts and seeds, five hours at each cast size, before quiet trips.
    const baseline = mode === 'lively' ? 8440 : 10489;
    // In Wild alone the same idle signals now leave the entire cast
    // awake. Compare at the original 53.41 awake companion hours.
    const raw = sum(all.trips);
    const count = mode === 'wild' ? raw * 53.41 * hour / all.awake : raw;
    console.log(mode, 'trips', raw, 'at baseline exposure', count.toFixed(1), 'before', baseline);
    if (!(Math.abs(count - baseline) <= .15 * baseline)) failures.push(mode + ' trip count outside 15%');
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
