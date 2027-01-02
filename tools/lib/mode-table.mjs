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
// One drawn action can try many sites. A successful group handoff
// supersedes earlier rejections, even if another player is added later.
export function meeting(tally, own, joined) {
  if (!own || own.joined) return;
  if (joined) {
    own.joined = true;
    tally.begun++;
    if (own.blocked) tally.noRoom--;
  } else if (!own.blocked) {
    own.blocked = true;
    tally.noRoom++;
  }
}

export function totals() {
  return { ms: 0, awake: 0, chances: 0, expectedDraws: 0, expected: 0, fallbacks: 0, draws: 0, empty: 0,
    meetings: { begun: 0, noRoom: 0 }, drawn: sizes(), starts: sizes(), friends: sizes(), trips: sizes(), overTrip: 0, far: 0, allowedFar: 0, ownTrips: {},
    medium: { rolls: 0, passed: 0, late: 0, grew: 0, stayedSmall: 0 },
    no: { still: 0, one: 0, all: 0, mode: 0, turn: 0 }, repeats: 0, overlap: 0, longest: 0,
    beds: 0, snow: 0, cuts: 0, errors: 0, sounds: sources(), flashes: sources(), distance: 0 };
}
export function add(to, from) {
  for (const [k, value] of Object.entries(from)) {
    if (typeof value === 'object') add(to[k] ??= {}, value);
    else if (['longest', 'distance', 'longestOdds'].includes(k)) to[k] = Math.max(to[k] ?? 0, value);
    else to[k] = (to[k] ?? 0) + value;
  }
  return to;
}
// Sample an ongoing clock at a random instant. An interval twice as
// long is twice as likely to contain that instant, so for a uniform
// range the squared length is uniform. Parties have their own opening.
export function startClocks(clocks, rules, random) {
  for (const timer of clocks) {
    if (timer.kind === 'party') continue;
    const range = rules[timer.kind].every;
    if (Array.isArray(range)) {
      const [lo, hi] = range;
      timer.interval = 60000 * Math.sqrt(lo ** 2 + random() * (hi ** 2 - lo ** 2));
    }
    timer.elapsed = random() * timer.interval;
  }
}

// A due clock keeps ticking. Discount only the part of this frame
// inside the gap when the file and a cast were otherwise ready.
export function gameTime(sample, timer, dt, gapLeft, ready) {
  const wait = Math.max(0, timer.elapsed - timer.interval);
  const due = Math.min(dt, wait);
  sample.eligible += dt;
  sample.longest = Math.max(sample.longest, wait);
  sample.due += due;
  const held = due + Math.min(0, gapLeft);
  if (held > 0 && ready()) sample.held += held;
}
export function expectedGames({ eligible, held, mean }, first = mean) {
  return Math.max(0, 1 + ((eligible - held) / 60000 - first) / mean);
}
export const sum = group => Object.values(group).reduce((a, b) => a + b, 0);
const format = n => Number(n.toFixed(2));
const three = (group, hours = 1) => Object.values(group).map(n => format(n / hours)).join('/');
export function print(label, row) {
  const hours = row.awake / hour;
  console.log(label, 'screen h', format(row.ms / hour), 'awake h', format(hours), 'opportunities', row.chances);
  console.log('                 small/medium/big    per awake hour');
  for (const k of ['drawn', 'starts', 'friends', 'trips']) console.log(k.padEnd(16), three(row[k]).padEnd(19), three(row[k], hours));
  console.log('meetings begun', row.meetings.begun, 'refused for room', row.meetings.noRoom);
  const m = row.medium;
  if (m.rolls) console.log('solo medium', m.passed, 'of', m.rolls, 'including upgrades', m.grew, 'of', m.late,
    'stayed small after a miss', m.stayedSmall);
  console.log('draws', row.draws, 'empty', row.empty, 'expected draws/starts', format(row.expectedDraws), format(row.expected), 'extra starts from life draws', row.fallbacks,
    'longest quiet s', row.longest / 1000, 'repeat <10m', row.repeats, 'overlap s', row.overlap / 1000);
  console.log('refused', row.no, 'trip violations', row.overTrip, 'life far admitted', row.allowedFar, 'of', row.far,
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
// Pool the actual chances before each draw. Blocked turns still count
// towards wait times, but had no chance of starting on that draw.
// For no starts the probability is at most exp(-expected). Also test
// severe underuse: at chance p, multiplying by exp(2p/3) and dividing
// by 3 on a start has mean exp(2p/3) * (1 - 2p/3) <= 1, even as p
// changes. Either test crosses its limit with probability <= 1/limit.
// Share 1/2000 across both tests and every companion in every mode.
export function starved(people, comparisons = Object.keys(people).length) {
  const threshold = Math.log(2 * 2000 * comparisons);
  return Object.entries(people).filter(([, { starts, expected }]) =>
    (!starts && expected >= threshold) ||
    2 * expected / 3 - starts * Math.log(3) >= threshold
  ).map(([id]) => id);
}
export function problems(mode, n, row) {
  const out = [];
  if (row.errors) out.push('runtime or admission violations');
  if (row.overTrip) out.push('trip outside limits');
  if (mode === 'ambient' && row.repeats) out.push('Ambient repeat');
  if (mode === 'ambient' && (row.sounds.automatic || row.flashes.automatic)) out.push('unrequested sound or flash');
  if (!row.expected || Math.abs(sum(row.starts) - row.fallbacks - row.expected) > .15 * row.expected) out.push('starts outside 15%');
  if (mode === 'relaxed' && n === 4 && sum(row.friends) < 2 * row.ms / hour) out.push('under two meetings per hour');
  return out;
}
