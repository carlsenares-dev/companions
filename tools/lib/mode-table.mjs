// Durations in ms. Keep integer totals until the last division, including
// the number of awake companion hours (not screen hours).
export const hour = 3600000;
const sizes = () => ({ small: 0, medium: 0, big: 0 });
const sources = () => ({ automatic: 0, hand: 0, show: 0, trip: 0 });
export function sourceOf(record, trips) {
  for (let r = record; r; r = r.outer) {
    if (trips.has(r)) return 'trip';
    if (['click', 'pickUp', 'drop'].includes(r.id)) return 'hand';
  }
  return record?.asked ? 'show' : 'automatic';
}
export function totals() {
  return { ms: 0, awake: 0, chances: 0, expectedDraws: 0, expected: 0, fallbacks: 0, draws: 0, empty: 0,
    drawn: sizes(), starts: sizes(), friends: sizes(), trips: sizes(), overTrip: 0,
    no: { still: 0, one: 0, all: 0, mode: 0, turn: 0 }, repeats: 0, overlap: 0, longest: 0,
    beds: 0, snow: 0, cuts: 0, errors: 0, sounds: sources(), flashes: sources(), distance: 0 };
}
export function add(to, from) {
  for (const [k, value] of Object.entries(from)) {
    if (typeof value === 'object') add(to[k], value);
    else if (['longest', 'distance', 'longestOdds'].includes(k)) to[k] = Math.max(to[k], value);
    else to[k] += value;
  }
  return to;
}
export const sum = group => Object.values(group).reduce((a, b) => a + b, 0);
const format = n => Number(n.toFixed(2));
const three = (group, hours = 1) => Object.values(group).map(n => format(n / hours)).join('/');
export function print(label, row) {
  const hours = row.awake / hour;
  console.log(label, 'screen h', format(row.ms / hour), 'awake h', format(hours), 'opportunities', row.chances);
  console.log('                 small/medium/big    per awake hour');
  for (const k of ['drawn', 'starts', 'friends', 'trips']) console.log(k.padEnd(16), three(row[k]).padEnd(19), three(row[k], hours));
  console.log('draws', row.draws, 'empty', row.empty, 'expected draws/starts', format(row.expectedDraws), format(row.expected), 'extra starts from life draws', row.fallbacks,
    'longest quiet s', row.longest / 1000, 'repeat <10m', row.repeats, 'overlap s', row.overlap / 1000);
  console.log('refused', row.no, 'trips above mode (excluded until quiet travel)', row.overTrip,
    'beds', row.beds, 'snow frames', row.snow, 'interruptions', row.cuts, 'sounds', row.sounds, 'flashes', row.flashes,
    'max displacement px', Math.round(row.distance), 'errors', row.errors);
}

// Keep the raw comparison visible even when the two have different odds.
export function longWaits(people) {
  const eligible = Object.entries(people).filter(([, p]) => p.eligible > 0);
  if (eligible.length < 2) return [];
  const total = eligible.reduce((n, [, p]) => n + p.longest, 0);
  return eligible.filter(([, p]) => p.longest > 0 && p.longest >= 3 * (total - p.longest) / (eligible.length - 1)).map(([id]) => id);
}
// In units of -log(probability of no start), a wait has an exponential
// tail. The expected maximum of k such waits is 1 + 1/2 + ... + 1/k.
// Compare the longest gap with three times that, not three mean gaps.
export function starved(people) {
  return Object.entries(people).filter(([, p]) => {
    let longest = 1;
    for (let k = 2; k <= p.starts + 1; k++) longest += 1 / k;
    return (p.starts ? p.longestOdds : p.odds) >= 3 * longest;
  }).map(([id]) => id);
}
export function problems(mode, n, row) {
  const out = [];
  if (row.errors) out.push('runtime or admission violations');
  if (mode === 'ambient' && row.repeats) out.push('Ambient repeat');
  if (mode === 'ambient' && (row.sounds.automatic || row.flashes.automatic)) out.push('unrequested sound or flash');
  if (!row.expected || Math.abs(sum(row.starts) - row.fallbacks - row.expected) > .15 * row.expected) out.push('starts outside 15%');
  if (mode === 'relaxed' && n === 4 && sum(row.friends) < 2 * row.ms / hour) out.push('under two meetings per hour');
  return out;
}
