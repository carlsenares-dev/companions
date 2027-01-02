// What the app needs on one computer (figures.mjs): which turns are played, what spoils one, and what is said of them
// in the end. Numbers in, text out: no app, no clock and no file, so all of it has tests (tests/live-figures.test.mjs).
//
//   row     one combination, such as five companions in Lively
//   turn    one start of the app for a row: left alone for a fixed time, then quit
//   block   turns in mirrored order (Z 5 20 20 5 Z), so that what gets faster or slower at a steady rate drops out of a
//           difference. Rows are only compared within one
//   Z       the same turn without the app: what the computer does by itself
//
// A share of the processor is told in points: 100 are one core that works all the time.
import { mb, one, row as line, sum } from './growth.mjs';
import { fromPage, fromSystem } from './lag.mjs';
import { difference } from './pairs.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND;

// ---------- what is played ----------
// Who they are is written out: a list made from the companions' folder would change with each new one.
const FIVE = ['bit', 'panda', 'lull', 'duck', 'poseidon'];
const TWENTY = ['bit', 'usb', 'loose-shadow', 'cat', 'panda', 'snail', 'ghost', 'spider', 'lull', 'gingerbread', 'clock', 'excel',
  'duck', 'lisp-alien', 'nutcracker', 'mona-lisa', 'poseidon', 'cupid', 'midas', 'nessie'];
// `screens`: who is on each screen, the first one first, and nobody on those that aren't named. Null: the app doesn't run.
export const ROWS = {
  Z: { name: 'Without the app', screens: null },
  5: { name: '5 companions', screens: [FIVE], mode: 'lively', weather: 'off', asleep: false },
  20: { name: '20 companions', screens: [TWENTY], mode: 'lively', weather: 'off', asleep: false },
};
// `compare`: which rows a block sets beside each other, [one, the one it is compared with]. Each is also compared with Z.
export const PLANS = {
  first: {
    about: 'Lively, no snow, everybody awake and on the first screen', power: 'mains',
    blocks: [{ id: 'A', turns: ['Z', '5', '20', '20', '5', 'Z'], compare: [['20', '5']] }],
  },
};

// The times of a turn are ages of the app, counted from the start of its program: so each is as old as the others when
// something of it is read, however long it took to start.
export const TIMES = {
  arrive: MINUTE,               // until everybody has to be there
  settle: 20 * SECOND,          // from then on, until it may count
  from: 50 * SECOND,            // from this age on the processor's work is counted
  counted: 2 * MINUTE,          // for so long
  parts: 4,                     // in so many pieces, so that a process that ends in between is noticed
  memory: 3 * MINUTE,           // the age at which the memory is read
  rest: 10 * SECOND,            // without the app: before and after the processor's own rate is measured
  calm: MINUTE, calmAtMost: 10 * MINUTE,   // the rest of the computer has to be calm for so long before the first turn, and is waited for no longer
  repeats: 20 * MINUTE,         // all turns together that are played again
};
// The same with shorter turns, to see whether everything works. Their numbers are no measurement, and the table says so.
export const shortened = seconds => (seconds * SECOND >= TIMES.counted ? TIMES : { ...TIMES, counted: seconds * SECOND, memory: TIMES.from + seconds * SECOND + 10 * SECOND,
  calm: 10 * SECOND, calmAtMost: MINUTE, repeats: 5 * MINUTE });
// For `check`: one turn as short as it can be.
export const GLANCE = { ...TIMES, from: 40 * SECOND, counted: 10 * SECOND, parts: 2, memory: 55 * SECOND };

// How long a plan takes, in ms, when nothing is played again and the computer is calm at once.
const TO_START = 5 * SECOND, TO_QUIT = 6 * SECOND;
export const lengthOf = (plan, times) => times.calm + times.settle + sum(plan.blocks.flatMap(b => b.turns), id =>
  (ROWS[id].screens ? TO_START + times.memory + TO_QUIT : 2 * times.rest + times.counted + TO_QUIT));

// ---------- what spoils a turn: the limits ----------
// Guesses, until they have been tried on many computers.
export const LIMITS = {
  hole: 3 * SECOND,      // between two looks at the computer, which come every second
  silent: 5 * SECOND,    // between two lines of a page about who is there, which come every second
  still: 10 * SECOND,    // without a frame where somebody is awake
  others: 20,            // points that everything but the app and the compositor may work more than in the last turn without the app
  against: 10,           // points that the app and the compositor may have more than the whole computer
  slower: 0.1,           // of the first turn's: how fast the processor counts, and how fast it does the same piece of work
  late: 5 * SECOND,      // after the age at which the memory is to be read
  short: 2 * SECOND,     // that the counted time may be shorter or longer
  calm: 50,              // points of everything but the compositor while the first turn is waited for
};
// A change to the app saves something only when so many blocks say so.
export const SAVING_TAKES = 3;

// ---------- clocks and counters ----------
const secs = ms => `${one(ms / SECOND)} s`, whole = ms => `${Math.round(ms / SECOND)} s`;
const finite = v => typeof v === 'number' && Number.isFinite(v);
// The time each pair of neighbors lies apart, the longest of them.
const longest = times => times.slice(1).reduce((most, t, i) => Math.max(most, t - times[i]), 0);

// A turn as it is noted (figures-play.mjs):
//   row, block, place (from 1), attempt (1, or 2 when it was played again)
//   from, to, until   when its counted time began and ended and when its memory had been read, in ms on the system's clock
//   cores
//   readings   [{ t, wall, machine: { idle, all }, compositor, app: [] }] over the counted time: how long all cores together did
//              nothing, and how long that is of all the time they had, both in seconds; the system's compositor and the app's
//              processes, each { key: its number and when it was started (ms), kind, seconds, cycles }: counted since it was
//              started, `cycles` null where the system tells the time itself. Or { why } it can't be read
//   rates      how many cycles the processor counted in a second before the turn and after it, [{ hz } or { why }]; none where time is told
//   memory     { from, to: the ages it was really read at, processes: [{ key, kind, memory, set }] }, or null
//   looks      what went on at the computer, every second: [{ t, wall, idle, front, display, screens, power: { ac, charging, percent, saver },
//              thermal }], null for what the system doesn't say
//   log        evidenceIn() of the app's log, or null without the app
//   speed      how long the same piece of work took after the turn, in ms
//   problems   what the app didn't do, in words

// What is used from the first reading to the last, in the counters' own units: { kinds: { kind: how much }, ended, strange }. First
// the difference of each process with itself, and only then is anything added up: a process that ended would take all it
// ever used out of a sum. `ended`: the kinds of those that were gone in a later reading. `strange`: of those that came without
// having been started since, or whose counter ran backwards.
const startOf = key => Number(key.split(' ')[1]), ROUNDED = SECOND;   // (macOS tells a process' start in whole seconds)
export function spent(readings, of, count) {
  const kinds = {}, ended = [], strange = [];
  for (const [i, now] of readings.entries()) {
    if (!i) continue;
    const before = new Map(of(readings[i - 1]).map(p => [p.key, p])), after = new Map(of(now).map(p => [p.key, p]));
    for (const [key, p] of before) if (!after.has(key)) ended.push(p.kind);
    for (const [key, p] of after) {
      const was = before.get(key), used = count(p) - (was ? count(was) : 0);
      if (used < 0 || (!was && !(startOf(key) >= readings[i - 1].wall - ROUNDED))) { strange.push(p.kind); continue; }
      kinds[p.kind] = (kinds[p.kind] ?? 0) + used;
    }
  }
  return { kinds, ended, strange };
}
// How busy the whole computer was between two readings, in points, or null.
export function busy(a, b, cores) {
  const all = b.machine.all - a.machine.all, idle = b.machine.idle - a.machine.idle;
  return all > 0 && idle >= 0 ? 100 * cores * (1 - Math.min(1, idle / all)) : null;
}
// How many cycles a second a turn's are converted by: the middle of what was measured right before and right after it.
function rateIn({ rates }) {
  const known = rates.map(r => r.hz).filter(finite);
  return known.length === rates.length && known.length ? { hz: sum(known, hz => hz) / known.length, apart: (Math.max(...known) - Math.min(...known)) / Math.max(...known) }
    : { why: 'how fast the processor counts its cycles could not be measured' };
}

// The app alone is a small part of it: without its pages' processes a number would look right and be far too low.
const isWhole = processes => ['app', 'page'].every(kind => processes.some(p => p.kind === kind)), NOT_WHOLE = "not all of the app's processes were found";

// A turn's numbers: { processor, kinds, compositor, computer, others } in points, { memory, set, memories: of each kind } in bytes, { frames } a
// second on the first screen; each null where it can't be told, and then `whys` has the reason under the same name. Besides
// { hz, apart: how much of it lies between the rates before and after }, and what spent() says of the app, { ended, strange }.
export function numbersOf(turn) {
  const { readings, cores, memory, log } = turn, runs = log !== null, whys = {};
  const found = { processor: null, kinds: {}, compositor: null, computer: null, others: null, memory: null, set: null, memories: {}, frames: null, hz: null, apart: 0, ended: [], strange: [], whys };
  const not = (names, why) => { for (const name of names) whys[name] ??= why; };
  const failed = readings.length < 2 ? 'nothing was counted' : readings.find(r => r.why)?.why;
  if (failed) not(['processor', 'compositor', 'computer', 'others'], failed);
  else {
    const [first, last] = [readings[0], readings.at(-1)], seconds = (last.t - first.t) / SECOND;
    const inCycles = readings.some(r => [r.compositor, ...r.app].some(p => p && p.cycles !== null)), rate = inCycles ? rateIn(turn) : { hz: null };
    const count = p => (inCycles ? p.cycles ?? NaN : p.seconds), points = used => (rate.why ? null : 100 * (inCycles ? used / rate.hz : used) / seconds);
    Object.assign(found, { hz: rate.hz ?? null, apart: rate.apart ?? 0 });
    found.computer = busy(first, last, cores);
    if (found.computer === null) not(['computer', 'others'], 'the system does not say how busy the computer is');
    if (runs) {
      const { kinds, ended, strange } = spent(readings, r => r.app, count), all = points(sum(Object.values(kinds), v => v));
      Object.assign(found, { ended, strange });
      if (!readings.every(r => isWhole(r.app))) not(['processor'], NOT_WHOLE);
      else if (finite(all)) { found.processor = all; found.kinds = Object.fromEntries(Object.entries(kinds).map(([kind, used]) => [kind, points(used)])); }
      else not(['processor'], rate.why ?? "the system does not say how much of the processor the app's processes used");
    }
    if (readings.every(r => r.compositor)) {
      const { kinds, ended, strange } = spent(readings, r => [r.compositor], count), used = points(kinds.compositor ?? 0);
      if (ended.length || strange.length) not(['compositor'], "the system's compositor was started anew");
      else if (finite(used)) found.compositor = used;
      else not(['compositor'], rate.why ?? 'the system does not say how much its compositor works');
    } else not(['compositor'], 'the system does not say what its compositor uses');
    if (found.computer !== null && found.compositor !== null && (!runs || found.processor !== null)) found.others = found.computer - found.compositor - (found.processor ?? 0);
    else not(['others'], 'what other programs did is not known without the numbers of the app, its compositor and the whole computer');
  }
  if (runs) {
    const there = [...new Map((memory?.processes ?? []).map(p => [p.key, p])).values()];   // (each process once)
    if (!memory?.why && !isWhole(there)) not(['memory', 'set'], NOT_WHOLE);
    else if (there.length && there.every(p => finite(p.memory))) {
      found.memory = sum(there, p => p.memory);
      for (const p of there) found.memories[p.kind] = (found.memories[p.kind] ?? 0) + p.memory;
    } else not(['memory'], memory?.why ?? 'the system does not say how much memory the app has');
    if (isWhole(there) && there.every(p => finite(p.set))) found.set = sum(there, p => p.set); else not(['set'], 'the system does not say how much of its memory is in the working set');
    const page = log.pages[0], seconds = (turn.to - turn.from) / SECOND;
    if (page && seconds > 0) found.frames = page.frames / seconds; else not(['frames'], 'the app has no log of its frames');
  }
  return found;
}

// ---------- what the app's log proves ----------
// What the log says of the time that counts, for every page: nothing of it is kept but this. `perMs`: how many ticks of the log's
// clock (`qpc`) are a millisecond. Returns
//   pages     a page for each screen, the first one first: { ever, always: who was there in any line and in all of them, asleep, awake:
//             who was so in any line, paused, lines, silence: the longest time without one, null when there is none, frames, still: the longest time
//             without a frame, power: the power modes its frames were planned for, covered: whether something filled that screen }
//   modes     the modes that were on
//   restarts  how many pages were started anew, failed: who stopped with an error, errors: how many it noted
//   screens   whether the app heard of other screens, session: what it heard of the session meanwhile
export function evidenceIn(entries, { perMs, from, to, until }) {
  const inLog = fromSystem(entries), [begin, end, last] = [from, to, until].map(t => inLog(t * perMs));
  const of = kind => entries.filter(e => e.kind === kind), within = e => e.t > begin && e.t <= last;
  // What held when it began, and every change since then.
  const through = list => [...[list.findLast(e => e.t <= begin)].filter(Boolean), ...list.filter(within)];
  const nothing = { ever: [], always: [], asleep: [], awake: [], paused: false, lines: 0, silence: null, frames: 0, still: null, power: [], covered: false };
  const labels = new Map(of('overlay').map(e => [e.overlay, e.primary]));
  const pages = [...labels].sort(([a, first], [b, second]) => second - first || a.localeCompare(b, 'en', { numeric: true })).map(([label]) => {
    const where = through(of('where').filter(e => e.overlay === label));
    if (!where.length) return nothing;
    const there = where.map(e => e.companions.map(c => c.id)), ever = [...new Set(there.flat())];
    const who = is => [...new Set(where.flatMap(e => e.companions.filter(is).map(c => c.id)))];
    const drawn = fromPage(entries, label).frames, frames = drawn.filter(f => f.at > begin && f.at <= end);
    return {
      ever, always: ever.filter(id => there.every(ids => ids.includes(id))), asleep: who(c => c.asleep), awake: who(c => !c.asleep),
      paused: where.some(e => e.paused), lines: where.length, silence: longest([Math.min(begin, where[0].t), ...where.map(e => e.t), last]),
      frames: frames.length, still: longest([begin, ...frames.map(f => f.at), end]), power: [...new Set(frames.map(f => f.mode))],
      covered: through(of('fullscreen').filter(e => e.overlay === label)).some(e => e.on),
    };
  });
  const begun = new Map();
  for (const e of of('attach')) begun.set(e.overlay, (begun.get(e.overlay) ?? 0) + 1);
  return {
    pages, modes: [...new Set(through(entries.filter(e => (e.kind === 'attach' || e.kind === 'mode') && e.mode)).map(e => e.mode))],
    restarts: Math.max(sum([...begun.values()], n => n - 1), of('page_gone').length), failed: [...new Set(of('failed').map(e => e.id))], errors: of('error').length,
    screens: of('monitors').length > 1, session: of('session').filter(within).map(e => e.event).filter(e => typeof e === 'string'),
  };
}

// ---------- what spoils a turn ----------
const names = list => list.join(', '), sameScreens = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// The looks that cover the time from `from` to `until`: with the last one before it and the first one after it.
function seenIn({ looks, from, until }) {
  const first = looks.findLastIndex(l => l.t <= from), last = looks.findIndex(l => l.t >= until);
  return { seen: looks.slice(Math.max(0, first), last < 0 ? undefined : last + 1), whole: first >= 0 && last >= 0 };
}
// Who should be on the screen with that page.
const meant = (row, i) => row.screens[i] ?? [];

// In the order in which they are told. `of({ turn, numbers, row, seen, whole, setup, times, limits, power, zero, first })` says in words what
// happened, or nothing: `seen` are the looks, `whole` whether they cover all of the time, `zero` what other programs did in the last turn without the app,
// `first` the first turn's { hz, speed }, `power` what the plan wants. 'disturbed': something else went on than was to be measured.
// 'not proven': nobody can say whether it did. Both count the same.
const DISTURBED = 'disturbed', UNPROVEN = 'not proven';
export const SPOILS = [
  // By whoever is at the computer.
  { name: 'touched', kind: DISTURBED, of: ({ turn, seen }) => seen.some(l => finite(l.idle) && l.t - l.idle > turn.from && l.t - l.idle <= turn.until) && 'somebody touched the computer' },
  { name: 'locked', kind: DISTURBED, of: ({ seen }) => seen.some(l => l.front === false) && 'the computer was locked, or the system asked something in front of everything' },
  { name: 'display', kind: DISTURBED, of: ({ seen }) => seen.some(l => l.display === false) && 'the screen was off' },
  { name: 'screens', kind: DISTURBED, of: ({ turn, seen, setup }) => (seen.some(l => l.screens && !sameScreens(l.screens, setup.screens)) || turn.log?.screens) && 'the screens changed' },
  { name: 'plug', kind: DISTURBED, of: ({ seen, power }) => {
    const all = seen.map(l => l.power).filter(Boolean), changed = key => new Set(all.map(p => p[key]).filter(v => v !== null)).size > 1;
    if (all.some(p => p.ac === (power !== 'mains'))) return power === 'mains' ? 'the plug was out' : 'the plug was in';
    return ['ac', 'charging', 'saver'].some(changed) && 'the plug, the charging or the energy saver changed';
  } },
  { name: 'pace', kind: DISTURBED, of: ({ turn, power }) => turn.log?.pages.some(p => p.power.some(mode => mode !== power)) && `the app did not draw as it does on ${power}` },
  { name: 'hot', kind: DISTURBED, of: ({ seen }) => seen.some(l => l.thermal > 0) && 'the computer was too hot to go on at full speed' },
  { name: 'slowed', kind: DISTURBED, of: ({ turn, numbers, first, limits }) => {
    const less = (now, then) => finite(now) && finite(then) && now < (1 - limits.slower) * then;
    if (numbers.apart > limits.slower) return 'the processor did not count at the same speed before and after';
    if (less(numbers.hz, first?.hz)) return 'the processor counted more slowly than in the first turn';
    return finite(turn.speed) && finite(first?.speed) && turn.speed > (1 + limits.slower) * first.speed && 'the computer was slower than after the first turn';
  } },
  { name: 'others', kind: DISTURBED, of: ({ numbers, zero, limits }) => finite(zero) && finite(numbers.others) && numbers.others > zero + limits.others &&
    `other programs worked more than without the app before it: by ${Math.round(numbers.others - zero)} % of a core` },
  // By the app.
  { name: 'app', kind: DISTURBED, of: ({ turn }) => turn.problems.length > 0 && `the app: ${turn.problems.join('; ')}` },
  { name: 'ended', kind: DISTURBED, of: ({ numbers }) => numbers.ended.length > 0 && `incomplete: a process of the app ended meanwhile (${names(numbers.ended.map(partOf))})` },
  { name: 'restarted', kind: DISTURBED, of: ({ turn }) => turn.log?.restarts > 0 && 'a page of the app was started anew' },
  { name: 'who', kind: DISTURBED, of: ({ turn, row }) => {
    for (const [i, page] of (turn.log?.pages ?? []).entries()) {
      if (!page.lines) continue;
      const missing = meant(row, i).filter(id => !page.always.includes(id)), more = page.ever.filter(id => !meant(row, i).includes(id)), on = i ? `screen ${i + 1}` : 'the first screen';
      if (missing.length || more.length) return [missing.length && `${names(missing)} ${missing.length > 1 ? 'were' : 'was'} not on ${on} all the time`, more.length && `${names(more)} ${more.length > 1 ? 'were' : 'was'} on ${on} too`].filter(Boolean).join(', and ');
    }
    return turn.log?.failed.length > 0 && `${names(turn.log.failed)} stopped with an error`;
  } },
  { name: 'asleep', kind: DISTURBED, of: ({ turn, row }) => {
    const wrong = (turn.log?.pages ?? []).flatMap(p => (row.asleep ? p.awake : p.asleep));
    return wrong.length > 0 && `${names(wrong)} ${row.asleep ? 'did not sleep all the time' : 'slept'}`;
  } },
  { name: 'paused', kind: DISTURBED, of: ({ turn }) => (turn.log?.pages.some(p => p.paused || p.covered) || turn.log?.session.length > 0) && 'the companions were paused, or something filled the whole screen' },
  { name: 'mode', kind: DISTURBED, of: ({ turn, row }) => turn.log?.modes.some(mode => mode !== row.mode) && `the mode was ${names(turn.log.modes)}, not ${row.mode}` },
  { name: 'still', kind: DISTURBED, of: ({ turn, row, limits }) => {
    const still = (turn.log?.pages ?? []).filter((p, i) => p.lines && !row.asleep && meant(row, i).length && p.still > limits.still);
    return still.length > 0 && `no frame was drawn for ${whole(Math.max(...still.map(p => p.still)))}`;
  } },
  // By the measurement itself.
  { name: 'short', kind: DISTURBED, of: ({ turn, times, limits }) => Math.abs(turn.to - turn.from - times.counted) > limits.short && `${whole(turn.to - turn.from)} were counted instead of ${whole(times.counted)}` },
  { name: 'late', kind: DISTURBED, of: ({ turn, times, limits }) => finite(turn.memory?.to) && Math.max(Math.abs(turn.memory.from - times.memory), Math.abs(turn.memory.to - times.memory)) > limits.late &&
    `the memory was read at the age of ${whole(turn.memory.to)} instead of ${whole(times.memory)}` },
  { name: 'hole', kind: UNPROVEN, of: ({ seen, whole: all, limits }) => {
    const gap = Math.max(longest(seen.map(l => l.t)), longest(seen.map(l => l.wall)));
    return (!all && 'the computer was not watched all the time') || (gap > limits.hole && `nobody watched the computer for ${secs(gap)}, or it slept`);
  } },
  { name: 'unseen', kind: UNPROVEN, of: ({ seen }) => {
    const not = Object.entries(WATCHED).filter(([, { is }]) => seen.some(l => !is(l))).map(([, { name }]) => name);
    return not.length > 0 && `the system does not say ${not.join(', ')}`;
  } },
  { name: 'strange', kind: UNPROVEN, of: ({ numbers }) => numbers.strange.length > 0 && `a process of the app was not listed from the start, or its counter ran backwards (${names(numbers.strange.map(partOf))})` },
  { name: 'against', kind: UNPROVEN, of: ({ numbers, limits }) => finite(numbers.others) && numbers.others < -limits.against && 'the numbers contradict each other: the app and the compositor worked more than the whole computer' },
  { name: 'alone', kind: UNPROVEN, of: ({ numbers }) => numbers.others === null && `whether other programs worked is not known: ${numbers.whys.others}` },
  { name: 'silent', kind: UNPROVEN, of: ({ turn, setup, limits }) => {
    if (!turn.log) return false;
    const { pages, modes } = turn.log;
    if (pages.length !== setup.screens.length) return `the app's log has ${pages.length} pages for ${setup.screens.length} ${setup.screens.length === 1 ? 'screen' : 'screens'}`;
    if (!modes.length) return "the app's log does not say the mode";
    if (pages.some(p => !p.lines)) return "the app's log does not say who was there";
    const silence = Math.max(...pages.map(p => p.silence));
    return silence > limits.silent && `the app's log does not say for ${secs(silence)} who was there`;
  } },
];
// What has to be seen of the computer all the time: in words for "the system does not say ...".
export const WATCHED = {
  idle: { name: 'when the last input was', is: l => finite(l.idle) },
  front: { name: 'whether the computer is locked', is: l => typeof l.front === 'boolean' },
  display: { name: 'whether the screen is on', is: l => typeof l.display === 'boolean' },
  screens: { name: 'which screens there are', is: l => l.screens?.length > 0 },
  power: { name: 'whether the plug is in', is: l => typeof l.power?.ac === 'boolean' },
};

// The turns of one block in the order they were played, each { turn, numbers, marks: [{ name, kind, what }] }. How fast the computer is goes by the
// first of them, and what other programs do by the last one without the app that nothing spoiled.
export function judged(turns, { rows = ROWS, setup, times, power, limits = LIMITS }) {
  let zero = null, first = null;
  return turns.map(turn => {
    const numbers = numbersOf(turn), row = rows[turn.row], { seen, whole: all } = seenIn(turn);
    const marks = SPOILS.flatMap(({ name, kind, of }) => {
      const what = of({ turn, numbers, row, seen, whole: all, setup, times, limits, power, zero, first });
      return what ? [{ name, kind, what }] : [];
    });
    first ??= { hz: numbers.hz, speed: turn.speed };
    if (!row.screens && numbers.others !== null && (zero === null || !marks.length)) zero = numbers.others;
    return { turn, numbers, marks };
  });
}

// ---------- the numbers of a block ----------
const PART = { app: 'the app itself', browser: "WebView2's own", page: 'pages', gpu: 'graphics', network: 'network', utility: 'utility', 'crash handler': 'crash handler', other: 'other' };
const partOf = kind => PART[kind] ?? PART.other;
const percent = v => `${one(v)} %`, tenths = v => `${(v / 1e6).toFixed(1)} MB`;
// The columns. `inZ`: it is there without the app too, so a row is also compared with Z in it. `by`: how a difference is told.
export const MEASURES = [
  { id: 'memory', name: { macOS: 'Memory (footprint, as in Activity Monitor)', Windows: 'Memory (private bytes)' }, show: mb, by: tenths },
  { id: 'set', only: 'Windows', name: { Windows: 'Memory (private working set, as in Task Manager)' }, show: mb, by: tenths },
  { id: 'processor', name: 'Processor, % of one core', show: percent, by: percent },
  { id: 'share', of: (n, cores) => (n.processor === null ? null : n.processor / cores), why: 'processor', name: 'Processor, % of the whole computer', show: percent, by: percent },
  { id: 'compositor', inZ: true, name: "The system's compositor, % of one core", show: percent, by: percent },
  { id: 'computer', inZ: true, name: 'Everything on the computer, % of one core', show: percent, by: percent },
  { id: 'frames', name: 'Frames a second', show: one, by: one },
];
const measures = system => MEASURES.filter(m => !m.only || m.only === system), nameOf = (m, system) => m.name[system] ?? m.name;
const valueOf = (m, { numbers, turn }) => (m.of ? m.of(numbers, turn.cores) : numbers[m.id]), whyOf = (m, { numbers }) => numbers.whys[m.why ?? m.id];

// A block's rows in the order of the plan, each { id, readings }: the turn that counts at each place, with `tries`, how often it was played.
export function readingsOf(plan, turns) {
  return [...new Set(plan.turns)].map(id => ({ id, readings: plan.turns.flatMap((row, i) => {
    const own = row === id ? turns.filter(({ turn }) => turn.place === i + 1) : [];
    return own.length ? [{ ...own.at(-1), tries: own.length }] : [];
  }) }));
}
// How much more one row has than another, of their two readings each: { by }, or { why } there is nothing to tell. Only when it is
// larger than what the two readings of either row lie apart: with Z that is what the computer did by itself.
export function compared(measure, one_, other) {
  const all = [...other, ...one_];
  if (all.length !== 4 || all.some(r => r.marks.length)) return { why: 'disturbed' };
  const values = all.map(r => valueOf(measure, r));
  if (!values.every(finite)) return { why: 'not read' };
  const { by, told } = difference(values.slice(0, 2), values.slice(2));
  return told ? { by } : { why: 'too small to tell' };
}

// ---------- the setup ----------
// { system: 'macOS' or 'Windows', release, arch, chip, cores, memory (bytes), screens, power: { ac, saver }, animations, app: { sha256, commit }, plan, times }.
const size = ({ width, height, scale }) => `${width} × ${height}${finite(scale) ? ` at ${Math.round(100 * scale)} %` : ''}`;
// What is different from when the blocks in a folder were played, in words; then theirs can't stand in one table.
export function differs(then, now) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return [
    !same(then.app, now.app) && 'another build of the app', (then.plan !== now.plan || !same(then.rows, now.rows)) && 'another plan', !same(then.times, now.times) && 'turns of another length',
    !same(then.screens, now.screens) && 'other screens', !same(then.power, now.power) && 'another state of the plug or the energy saver',
    !same([then.system, then.release, then.arch, then.chip, then.cores, then.memory], [now.system, now.release, now.arch, now.chip, now.cores, now.memory]) && 'another computer or system',
  ].filter(Boolean);
}
// What keeps a plan from being played on this computer as it is now: [[what there is, why not]].
export function inTheWay(setup, plan) {
  const onMains = plan.power === 'mains';
  return [
    !setup.app.commit && ['Nothing says from which commit this app was built (--commit)', 'nobody knows which build this is'],
    setup.power.ac !== onMains && [setup.power.ac === null ? 'The system does not say whether the plug is in' : `The plug is ${onMains ? 'out' : 'in'}`, `the plug has to be ${onMains ? 'in' : 'out'}`],
    setup.power.saver && ['The energy saver is on', 'the energy saver has to be off'],
  ].filter(Boolean);
}
// What a program says of a problem can name folders, and with them whose computer this is: they are taken out. (Rather a word too much.)
export const plain = text => String(text?.message ?? text).split('\n')[0].replace(/(?:[A-Za-z]:|~)?[\\/](?:[^'"<>|\n]*[\\/])?[^\s'"<>|,;)]*/g, '…');

// ---------- the table ----------
const aboutComputer = s => [`${s.system} ${s.release} (${s.arch}), ${s.chip}, ${s.cores} cores, ${Math.round(s.memory / 1e9)} GB of memory`,
  `${s.screens.length === 1 ? 'One screen' : `${s.screens.length} screens`}: ${s.screens.map(size).join(', ')}`,
  `The plug is ${s.power.ac ? 'in' : 'out'}${s.power.saver ? ', the energy saver is on' : ''}. ${s.animations === null ? 'The system does not say whether it shows animations' : s.animations ? 'The system shows animations' : 'The system shows no animations: companions move less for who wants less motion'}`];
const cellsOf = (m, readings) => (readings.length ? readings.map(r => {
  const v = valueOf(m, r);
  return !finite(v) ? '–' : r.marks.length ? `(${m.show(v)})` : m.show(v);
}).join(' · ') : '–');
const signed = (v, show) => (/[1-9]/.test(show(Math.abs(v))) ? `${v < 0 ? '−' : '+'}${show(Math.abs(v))}` : 'too small to tell');
const nth = ['1st', '2nd'];

// What a turn rests on, in a few words each.
function evidence({ turn }, row, screens) {
  const { seen } = seenIn(turn), watched = `${seen.length} looks, at most ${secs(longest(seen.map(l => l.t)))} apart`;
  if (!turn.log) return ['nobody', '–', '–', watched, '–'];
  const { pages, modes } = turn.log, who = pages.map((p, i) => `${i ? `screen ${i + 1}` : 'first screen'}: ${p.always.length ? names(row.screens[i]?.filter(id => p.always.includes(id)) ?? p.always) : 'nobody'}`).join('; ');
  const slept = pages.flatMap(p => p.asleep), page = pages[0];
  return [who || '–', names(modes) || '–', !page ? '–' : `${slept.length ? `${names(slept)} slept` : 'all awake'}${pages.some(p => p.paused) ? ', paused' : ', never paused'} in ${sum(pages, p => p.lines)} lines; ${page.frames.toLocaleString('en')} frames, at most ${finite(page.still) ? secs(page.still) : '–'} without one${pages.length < screens.length ? ' (not every screen has a page)' : ''}`,
    watched, finite(turn.memory?.to) ? secs(turn.memory.to) : '–'];
}

// results: { setup, rows, calm: { waited (ms), calm } or null, blocks: { id: { turns } } }; plan: one of PLANS. In Markdown.
export function tableOf({ setup, calm = null, blocks }, plan) {
  const { system, times, rows = ROWS } = setup, out = ['# What the app needs on this computer', ''];
  if (times.counted < TIMES.counted) out.push(`⚠️ **This is a try with shortened turns (${whole(times.counted)} counted instead of ${whole(TIMES.counted)}), not a measurement.**`, '');
  out.push(...[
    `The app: built from commit ${setup.app.commit}; SHA-256 of its program ${setup.app.sha256}`, ...aboutComputer(setup),
    `${plan.about}. Each turn counted for ${whole(times.counted)} from ${whole(times.from)} after the start on, its memory read after ${whole(times.memory)}`,
    'The app kept a log meanwhile of who is there and of its frames. An installed one does not, so its own numbers have that in them',
    ...(calm && !calm.calm ? [`⚠️ The computer was not calm before the first turn: it was begun after ${Math.round(calm.waited / MINUTE)} min all the same`] : []),
  ].map(text => `- ${text}.`), '');

  const columns = measures(system);
  for (const block of plan.blocks) {
    const played = blocks[block.id];
    if (!played) { out.push(`Block ${block.id} (${block.turns.join(' · ')}) was not played to its end, so nothing of it is told.`, ''); continue; }
    const turns = judged(played.turns, { rows, setup, times, power: plan.power }), found = readingsOf(block, turns), of = id => found.find(r => r.id === id).readings;
    out.push(`## Block ${block.id}: ${block.turns.join(' · ')}`, '', 'Both readings of each row, in the order of time.', '',
      line(['', ...columns.map(m => nameOf(m, system))]), line(['---', ...columns.map(() => '---:')]),
      ...found.map(({ id, readings }) => line([rows[id].name, ...columns.map(m => (!rows[id].screens && !m.inZ ? '–' : cellsOf(m, readings)))])), '');

    const kinds = Object.keys(PART).filter(kind => turns.some(({ numbers }) => kind in numbers.kinds || kind in numbers.memories)), ran = found.filter(({ id }) => rows[id].screens);
    if (kinds.length) {
      const part = (readings, of_, show) => readings.map(r => { const v = of_(r.numbers); return !finite(v) ? '–' : r.marks.length ? `(${show(v)})` : show(v); }).join(' · ');
      out.push('By part: memory, and % of one core.', '', line(['', ...kinds.map(partOf)]), line(['---', ...kinds.map(() => '---:')]),
        ...ran.flatMap(({ id, readings }) => [line([`${rows[id].name}, memory`, ...kinds.map(kind => part(readings, n => n.memories[kind], mb))]), line([`${rows[id].name}, processor`, ...kinds.map(kind => part(readings, n => n.kinds[kind], percent))])]), '');
    }

    const pairs = [...ran.map(({ id }) => [id, 'Z']), ...block.compare], told = pairs.map(([a, b]) => [`${rows[a].name} − ${rows[b].name.toLowerCase()}`, ...columns.map(m => {
      if (!rows[b].screens && !m.inZ) return '–';
      const { by, why } = compared(m, of(a), of(b));
      return why ?? signed(by, m.by);
    })]);
    out.push('Differences: only where one is larger than what the two readings of each row lie apart.', '', line(['', ...columns.map(m => nameOf(m, system))]), line(['---', ...columns.map(() => '---:')]), ...told.map(line), '');

    const last = new Set(found.flatMap(({ readings }) => readings.map(r => r.turn))), reasons = new Map();
    for (const { id, readings } of found) for (const [i, r] of readings.entries()) {
      const where = `${rows[id].name}, ${nth[i] ?? i + 1} reading`;
      for (const kind of [DISTURBED, UNPROVEN]) {
        const marks = r.marks.filter(m => m.kind === kind);
        if (marks.length) out.push(`- ${where}: ${kind}: ${marks.map(m => m.what).join('; ')}${r.tries > 1 ? ` (played ${r.tries} times)` : ''}.`);
      }
      for (const m of columns) if ((rows[id].screens || m.inZ) && !finite(valueOf(m, r))) reasons.set(`${nameOf(m, system)}: ${whyOf(m, r)}`, [...(reasons.get(`${nameOf(m, system)}: ${whyOf(m, r)}`) ?? []), where]);
    }
    for (const [why, at] of reasons) out.push(`- – ${why} (${at.join('; ')}).`);
    const again = turns.filter(r => r.marks.length && !last.has(r.turn));
    for (const r of again) out.push(`- ${rows[r.turn.row].name} (turn ${r.turn.place}) was played again: ${r.marks.map(m => m.what).join('; ')}.`);
    if (out.at(-1) !== '') out.push('');

    out.push('What each reading rests on.', '', line(['', 'Who was there', 'Mode', 'Awake, and drawn', 'The computer, watched', 'Memory read at the age of']), line(Array(6).fill('---')),
      ...found.flatMap(({ id, readings }) => readings.map((r, i) => line([`${rows[id].name}, ${nth[i] ?? i + 1}`, ...evidence(r, rows[id], setup.screens)]))), '');
  }

  const many = Object.keys(blocks).length;
  out.push(`In brackets: disturbed or not proven, and in no difference. "–": not there, or not read, with the reason. "Too small to tell": the two readings of a row lie further apart than the rows do.${many < SAVING_TAKES ? ` Whether a change to the app saves something takes ${SAVING_TAKES} blocks that say so; there ${many === 1 ? 'is one' : `are ${many}`} here.` : ''}`);
  return `${out.join('\n')}\n`;
}

// ---------- what `check` says ----------
// Of { setup, why: why the app didn't start, or null, turn: one short turn, or null }. Returns { lines, ready }: one line for each thing, and the last one says whether the plan can be played.
const EVIDENCE = ['pace', 'app', 'ended', 'restarted', 'who', 'asleep', 'paused', 'mode', 'still', 'hole', 'strange', 'against', 'silent'];
export function aboutCheck({ setup, why = null, turn = null }, plan, times = GLANCE) {
  const lines = [], against = [], { system } = setup;
  const good = text => lines.push(`✓ ${text}`), bad = (text, because = text) => { lines.push(`✗ ${text}`); against.push(because); }, note = text => lines.push(`· ${text}`);
  for (const text of aboutComputer(setup)) note(text);
  if (setup.app.commit) good(`The app was built from commit ${setup.app.commit}`);
  for (const [what, because] of inTheWay(setup, plan)) bad(what, because);
  if (why) bad(why);
  if (turn) {
    const [{ numbers, marks }] = judged([turn], { setup, times, power: plan.power }), { seen } = seenIn(turn);
    for (const { name, is } of Object.values(WATCHED)) if (seen.length && seen.every(is)) good(`The system says ${name}`); else bad(`The system does not say ${name}`);
    if (system === 'macOS') good('macOS says when the computer is too hot'); else note('Windows does not say when the computer is too hot: how fast the processor counts is measured instead');
    for (const m of measures(system)) {
      const v = m.of ? m.of(numbers, turn.cores) : numbers[m.id], name = nameOf(m, system);
      if (finite(v)) good(`${name}: ${m.show(v)}`); else bad(`${name}: ${numbers.whys[m.why ?? m.id]}`, `this can't be read: ${name}`);
    }
    const wrong = marks.filter(m => EVIDENCE.includes(m.name));
    if (wrong.length) for (const m of wrong) bad(`${m.what[0].toUpperCase()}${m.what.slice(1)}`, m.what); else good("The app's log proves who was there, the mode, that nobody slept and that it was drawn");
    for (const m of marks) if (m.name === 'hot' || m.name === 'locked' || m.name === 'display') bad(`${m.what[0].toUpperCase()}${m.what.slice(1)}`, m.what);
    for (const m of marks) if (m.name === 'short' || m.name === 'late') note(`The app took long to start: ${m.what}. Once more, and it may not`);
    if (finite(numbers.others)) note(`Other programs work ${percent(numbers.others)} of one core now. The fewer run, the better`);
  }
  const ready = !against.length;
  return { lines: [...lines, ready ? 'ready' : `not ready, because ${[...new Set(against.map(a => a[0].toLowerCase() + a.slice(1)))].join('; ')}`], ready };
}

// ---------- a try of all of it ----------
// What is wrong with a try (figures-pack.mjs --try), a line for each; none when it works. `check`, `plan` and `again` are { code, text } of three runs of the
// command, the last one the same as the one before; `results` and `table` are what the folder had after the second one, `after` the table after the
// third; `names`: what must stand nowhere. Marks are nothing wrong: on a computer that is lent out something always goes on.
export function wrongIn({ check, plan, again, results, table, after, names }) {
  const said = check.text.trimEnd().split('\n').at(-1), wrong = [], turns = Object.values(results?.blocks ?? {}).flatMap(b => b.turns);
  if (!(check.code === 0 && said === 'ready') && !(check.code === 1 && said.startsWith('not ready, because '))) wrong.push(`check ended with ${check.code} and said neither "ready" nor what is in the way`);
  if (plan.code !== 0) wrong.push(`the plan ended with ${plan.code}`);
  if (!table) wrong.push('there is no table'); else if (!table.includes('This is a try')) wrong.push('the table does not say that it is a try');
  if (!turns.length) wrong.push('there are no turns');
  for (const turn of turns) {
    const numbers = numbersOf(turn), ran = Boolean(results.setup.rows[turn.row].screens);
    for (const m of measures(results.setup.system)) if ((ran || m.inZ) && !finite(valueOf(m, { numbers, turn }))) wrong.push(`turn ${turn.place} (${turn.row}) has no number for "${nameOf(m, results.setup.system)}": ${whyOf(m, { numbers }) ?? 'nobody knows why'}`);
  }
  if (again.code !== 0 || /^Turn \d/m.test(again.text)) wrong.push('the same command again did not find everything played');
  else if (after !== table) wrong.push('the same command again made another table');
  const all = Object.entries({ 'what check says': check.text, 'what the plan says': plan.text + again.text, 'the results': JSON.stringify(results), 'the table': String(table) });
  for (const [where, text] of all) if (names.some(name => text.toLowerCase().includes(name.toLowerCase()))) wrong.push(`${where} has a name in it that should be nowhere`);
  return wrong;
}
