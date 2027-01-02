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
import { strengthAt } from '../../../engine/weather/showers.js';
import { PARTS } from '../../app/timing.js';
import { median } from './answering.mjs';
import { mb, one, row as line, sum } from './growth.mjs';
import { fromPage, fromSystem } from './lag.mjs';
import { difference } from './pairs.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE;

// ---------- what is played ----------
// Who they are is written out: a list made from the companions' folder would change with each new one.
const FIVE = ['bit', 'panda', 'lull', 'duck', 'poseidon'];
const TWENTY = ['bit', 'usb', 'loose-shadow', 'cat', 'panda', 'snail', 'ghost', 'spider', 'lull', 'gingerbread', 'clock', 'excel',
  'duck', 'lisp-alien', 'nutcracker', 'mona-lisa', 'poseidon', 'cupid', 'midas', 'nessie'];
const OTHER_FIVE = ['loose-shadow', 'ghost', 'clock', 'nutcracker', 'midas'], TEN = FIVE.flatMap((id, i) => [id, OTHER_FIVE[i]]);
const FIFTY = ['bit', 'byte', 'unread', 'packet', 'glyph', 'loose-shadow', 'chrome', 'dog', 'hamster', 'otter', 'panda', 'cow', 'frog', 'tardigrade', 'jellyfish', 'ghost', 'goldfish', 'skeleton', 'coffee',
  'odd-sock', 'lull', 'santa', 'easter-bunny', 'jack-o-lantern', 'recycle-bin', 'clock', 'mail', 'steam', 'teams', 'tux', 'duck', 'slonik', 'camelia', 'koro', 'white-rabbit', 'nutcracker', 'frankenstein', 'cthulhu',
  'lucky-cat', 'nota-bot', 'poseidon', 'athena', 'apollo', 'persephone', 'anansi', 'midas', 'kitsune', 'jiangshi', 'ratatoskr', 'kratt'];
// Snow begins this long before the app starts, without a break since then: a page that opens shows what fell meanwhile. So it lies from the start, as high in each turn as in the others. As in a shower,
// it still grows, and is drawn again and again for that; after an hour it is as high as it gets, and only what falls changes.
const SHOWER = 2 * MINUTE;
const five = (name, more) => ({ name, screens: [FIVE], mode: 'lively', weather: 'off', asleep: false, ...more });
// `screens`: who is on each screen, the first one first, and nobody on those that aren't named. Null: the app doesn't run. `snowed`: for how long it has snowed when the app starts.
// `unseen`: nobody can see them while it counts: 'hidden' (Hide everyone), or 'dark' (the app is told that the screen is off; it stays on).
export const ROWS = {
  Z: { name: 'Without the app', screens: null },
  5: five('5 companions'),
  10: five('10 companions', { screens: [TEN] }),
  20: five('20 companions', { screens: [TWENTY] }),
  50: five('50 companions', { screens: [FIFTY] }),
  '5-snow': five('5 companions while it snows', { weather: 'snow', snowed: SHOWER }),
  '5-snow-long': five('5 companions after an hour of snow', { weather: 'snow', snowed: HOUR }),
  '5-ambient': five('5 companions in Ambient', { mode: 'ambient' }),
  '5-relaxed': five('5 companions in Relaxed', { mode: 'relaxed' }),
  '5-wild': five('5 companions in Wild', { mode: 'wild' }),
  '20-wild-snow': five('20 companions in Wild while it snows', { screens: [TWENTY], mode: 'wild', weather: 'snow', snowed: SHOWER }),
  '5-0': five('5 companions, the second screen empty', { screens: [FIVE, []] }),
  '5-5': five('5 companions on each of two screens', { screens: [FIVE, OTHER_FIVE] }),
  '5-0-snow': five('5 companions while it snows, the second screen empty', { screens: [FIVE, []], weather: 'snow', snowed: SHOWER }),
  '5-asleep': five('5 companions asleep', { asleep: true }),
  '5-hidden': five('5 companions after "Hide everyone"', { unseen: 'hidden' }),
  '5-dark': five('5 companions while the screen is off', { unseen: 'dark' }),
};
const WILD = 'In Wild it is chance what goes on (fights, parties). No two turns are alike, so what is told of it is from where to where, and a difference only when it is larger than that';
// `compare`: which rows a block sets beside each other, [one, the one it is compared with]. Each is also compared with Z. `times`: where the turns have others than TIMES, all turns of a plan the same.
// `screens`: how many there have to be, where that matters. `notes`: what has to be known of its numbers.
export const PLANS = {
  first: {
    about: 'Lively, no snow, everybody awake and on the first screen', power: 'mains',
    blocks: [{ id: 'A', turns: ['Z', '5', '20', '20', '5', 'Z'], compare: [['20', '5']] }],
  },
  snow: {
    about: 'Lively, everybody awake and on the first screen, without snow, in a shower that began 2 min before the app started, and after an hour of snow', power: 'mains', times: { counted: 3 * MINUTE, memory: 4 * MINUTE },
    blocks: [{ id: 'A', turns: ['Z', '5', '5-snow', '5-snow-long', '5-snow-long', '5-snow', '5', 'Z'], compare: [['5-snow', '5'], ['5-snow-long', '5'], ['5-snow', '5-snow-long']] }],
  },
  modes: {
    about: 'The four modes, no snow, everybody awake and on the first screen. The row that names no mode is Lively', power: 'mains', times: { counted: 3 * MINUTE, memory: 4 * MINUTE }, notes: [WILD],
    blocks: [{ id: 'A', turns: ['Z', '5-ambient', '5-relaxed', '5', '5-wild', '5-wild', '5', '5-relaxed', '5-ambient', 'Z'], compare: [['5-ambient', '5'], ['5-relaxed', '5'], ['5-wild', '5']] }],
  },
  screens: {
    about: 'Two screens, Lively, everybody awake', power: 'mains', screens: 2, times: { counted: 4 * MINUTE, memory: 5 * MINUTE },
    blocks: [{ id: 'A', turns: ['Z', '5-0', '5-5', '5-0-snow', '5-0-snow', '5-5', '5-0', 'Z'], compare: [['5-5', '5-0'], ['5-0-snow', '5-0']] }],
  },
  many: {
    about: '10 and 50 in Lively without snow, and 20 in Wild while it snows; everybody awake and on the first screen', power: 'mains', times: { arrive: 90 * SECOND, from: 80 * SECOND, counted: 4 * MINUTE, memory: 330 * SECOND },
    notes: [WILD, 'With more than 20 on a screen the app makes no flakes there, so with snow 20 cost the most'],
    blocks: [{ id: 'A', turns: ['Z', '10', '50', '20-wild-snow', '20-wild-snow', '50', '10', 'Z'], compare: [['50', '10'], ['20-wild-snow', '10']] }],
  },
  rest: {
    about: 'Lively, no snow, on the first screen: awake, asleep, hidden by "Hide everyone", and as the app is while the screen is off', power: 'mains', times: { from: 90 * SECOND, memory: 220 * SECOND },
    notes: ['The screen stays on all the time, and the app is told that it is off. So what the system itself saves then is in none of these numbers'],
    blocks: [{ id: 'A', turns: ['Z', '5', '5-asleep', '5-hidden', '5-dark', '5-dark', '5-hidden', '5-asleep', '5', 'Z'], compare: [['5-asleep', '5'], ['5-hidden', '5'], ['5-dark', '5']] }],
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
export const timesOf = plan => (plan.times ? { ...TIMES, ...plan.times } : TIMES);
// The same with shorter turns, to see whether everything works. Their numbers are no measurement, and the table says so.
export const shortened = (seconds, times = TIMES) => (seconds * SECOND >= times.counted ? times : { ...times, counted: seconds * SECOND, memory: times.from + seconds * SECOND + 10 * SECOND,
  calm: 10 * SECOND, calmAtMost: MINUTE, repeats: 5 * MINUTE });
// For `check`: one turn as short as it can be.
export const GLANCE = { ...TIMES, from: 40 * SECOND, counted: 10 * SECOND, parts: 2, memory: 55 * SECOND };

// How long a plan takes, in ms, when nothing is played again and the computer is calm at once.
const TO_START = 5 * SECOND, TO_QUIT = 6 * SECOND, lengthOfTurn = (id, times) => (ROWS[id].screens ? TO_START + times.memory + TO_QUIT : 2 * times.rest + times.counted + TO_QUIT);
export const lengthOf = (plan, times) => times.calm + times.settle + sum(plan.blocks.flatMap(b => b.turns), id => lengthOfTurn(id, times));

// Now and then snow that goes on for long becomes a big snowfall for some minutes, at times that follow from the clock alone. Those are no time to compare anything with: how long to wait, in ms, until
// a block that begins at `wall` has none in its turns with snow. (A turn can take longer than planned, so each of them may begin up to so much later for every turn before it.)
const LATER = 15 * SECOND, WAITS = 2 * HOUR;
export const isBig = wall => strengthAt(wall, 'always', 1) > 0;
export function waitFor({ turns }, times, wall, big = isBig) {
  let at = 0;
  const snowy = turns.flatMap((id, i) => { const from = at; at += lengthOfTurn(id, times); return ROWS[id].weather === 'snow' ? [[from, at + i * LATER]] : []; });
  const meets = wait => snowy.some(([from, to]) => { for (let t = from; t < to; t += LATER) if (big(wall + wait + t)) return true; return big(wall + wait + to); });
  for (let wait = 0; wait < WAITS; wait += MINUTE / 2) if (!meets(wait)) return wait;
  return 0;
}

// ---------- what spoils a turn: the limits ----------
// Guesses, until they have been tried on many computers.
export const LIMITS = {
  hole: 3 * SECOND,      // between two looks at the computer, which come every second
  silent: 5 * SECOND,    // between two lines of a page about who is there, which come every second
  still: 10 * SECOND,    // without a frame where somebody is awake
  unseen: 5,             // frames on a page while nobody can see it
  others: 20,            // points that everything but the app and the compositor may work more than in the last turn without the app
  against: 10,           // points that the app and the compositor may have more than the whole computer
  slower: 0.1,           // of the first turn's: how fast the processor counts, and how fast it does the same piece of work
  late: 5 * SECOND,      // from the ages at which the processor is to be counted from and the memory read
  short: 2 * SECOND,     // that the counted time may be shorter or longer, and each reading in it beside its time
  skew: 500,             // from the first to the last thing that is asked for one reading
  counters: 0.1,         // of the time that passed: how far the whole computer's own count of it may be off
  broken: 5 * MINUTE,    // between two turns of a block
  calm: 50,              // points of everything but the compositor while the first turn is waited for
};
// A change to the app saves something only when so many blocks say so.
export const SAVING_TAKES = 3;

// ---------- what went wrong, in our own words ----------
// What a program or the system says of a problem can have anything in it: folders, people's names, the title of a window. So none of it is ever passed on, only
// which of these it was, with the numbers in it. What is said here stays the same when it comes by again.
const WATCHER = 'the helper that watches the computer', FOR_TESTS = 'Test a copy built with --config tests/live/build.json (desktop/README.md, The live test)';
const HOW = /\b(exit code -?\d{1,10}|signal SIG(?:KILL|TERM|INT|HUP|QUIT|ABRT|SEGV|BUS|ILL|TRAP|FPE|PIPE))\b/, how = text => text.match(HOW)?.[1];
const known = new Set(Object.values(ROWS).flatMap(row => row.screens ?? []).flat());
const REASONS = [
  [/^[\w-]+(?:, [\w-]+)* never came$/, ([all]) => `${all.slice(0, -' never came'.length).split(', ').filter(id => known.has(id)).join(', ') || 'somebody'} never came`],
  [/not everybody was drawn within (\d+) s/, ([all]) => all],
  [/it still ran (\d+) s after Quit/, ([all]) => all],
  [/Quit was held/, "Quit was held, since something wasn't saved"],
  [/its log has no "quit" line/, 'its log has no "quit" line'],
  [/\bit ended with /, (_, text) => `after Quit it ended with ${how(text) ?? 'an error'}`],
  [/\bspawn\b.*\b(ENOENT|EACCES|EPERM|UNKNOWN)\b|the system did not start it \((\w+)\)/s, ([, a, b]) => `the system did not start it (${/^(ENOENT|EACCES|EPERM|UNKNOWN)$/.test(a ?? b) ? a ?? b : 'UNKNOWN'})`],
  [/the app is gone|it was gone already/, (_, text) => `the app is gone${how(text) ? ` (${how(text)})` : ''}`],
  [/no overlay page reported that it started/, 'no overlay page reported that it started'],
  [/its page times the frames/, 'its page times the frames: its log has none of them'],
  [/helper is gone/, `${WATCHER} is gone`],
  [/no answer within (\d+) s/, ([, s]) => `${WATCHER} gave no answer within ${s} s`],
  [/^The test's own window: /, `${WATCHER} could not do what it was asked for`],
  [/swiftc|csc\.exe/, `${WATCHER} could not be compiled here`],
  [/Windows counted no cycles of a thread that was at work/, ([all]) => all],
  [/for the same work the processor counted from [\d,]+ to [\d,]+ million cycles a second/, ([all]) => all],
  [/Windows refused it/, ([all]) => all],
  [/is an installed copy/, `This is an installed copy. ${FOR_TESTS}`],
  [/is built as Companions itself/, `This app is built as Companions itself. ${FOR_TESTS}`],
  [/names no program in its Info\.plist/, 'The app names no program in its Info.plist'],
  [/is a file\. Name a new or an empty folder/, 'What --out names is a file. Name a new or an empty folder'],
  [/has files in it that this tool did not make/, 'The folder that --out names has files in it that this tool did not make. Name a new or an empty folder'],
  [/\b(ENOSPC|EDQUOT)\b/, 'the drive is full'],
  [/\b(EACCES|EPERM|EROFS)\b/, 'the system did not allow it'],
  [/\bENOENT\b.*Info\.plist/s, 'There is no such app'],
  [/\bENOENT\b/, 'a file that is needed is not there'],
  [/\b(EBUSY|ENOTEMPTY|EMFILE|ENFILE)\b/, 'something else uses a file that is needed'],
  [/\bETIMEDOUT\b/, 'the system did not answer in time'],
], OTHER = 'something else went wrong', FIXED = new Set([OTHER, ...REASONS.map(([, says]) => says).filter(says => typeof says === 'string')]);
// An error whose text is ours from the first word to the last.
export class Told extends Error {}
export function reasonOf(problem) {
  const text = String(problem?.message ?? problem);
  if (problem instanceof Told || FIXED.has(text)) return text;
  for (const [is, says] of REASONS) { const found = text.match(is); if (found) return typeof says === 'string' ? says : says(found, text); }
  return OTHER;
}
// A word of the app's log that is told, as who was there: one that looks like something else isn't.
const word = (text, otherwise) => (typeof text === 'string' && /^[\w-]{1,40}$/.test(text) ? text : otherwise);

// ---------- clocks and counters ----------
const secs = ms => `${one(ms / SECOND)} s`, whole = ms => `${Math.round(ms / SECOND)} s`;
const finite = v => typeof v === 'number' && Number.isFinite(v);
// The time each pair of neighbors lies apart, the longest of them.
const longest = times => times.slice(1).reduce((most, t, i) => Math.max(most, t - times[i]), 0);

// A turn as it is noted (figures-play.mjs):
//   row, block, place (from 1), attempt (1, or 2 when it was played again)
//   from, to, until   when its counted time began and ended and when its memory had been read, in ms on the system's clock
//   begun      how old the app was at the first reading, in ms, by when the system says that it was started; not there where it doesn't
//   cores
//   readings   [{ t, wall, took, machine, compositor, app: [], besides: how many other Companions there are }] over the counted time: of the whole computer { idle, all }, how long all
//              cores together did nothing and how long that is of all the time they had, in seconds, or { cycles, all } where the cycles of all processes are counted; the system's compositor and the app's
//              processes, each { key: its number and when it was started (ms), kind, seconds, cycles }: counted since it was
//              started, `cycles` null where the system tells the time itself; `took`: how long it took to ask for all of that, in ms. Or { why } it can't be read
//   rates      how many cycles the processor counted in a second before the turn and after it, [{ hz } or { why }]; none where time is told
//   memory     { from, to: the ages it was really read at the last time, processes: [{ key, kind, memory, set }], earlier: the same lists as often as the processor's
//              work was read }, or { why } it can't be read, or null
//   looks      what went on at the computer, every second: [{ t, wall, idle, front, display, screens, power: { ac, charging, percent, saver },
//              thermal }], null for what the system doesn't say
//   log        evidenceIn() of the app's log, or null without the app
//   speed      how long the same piece of work took after the turn, in ms
//   problems   what the app didn't do, in words

// What is used from the first reading to the last, in the counters' own units: { kinds: { kind: how much }, ended, strange }. First
// the difference of each process with itself, and only then is anything added up: a process that ended would take all it
// ever used out of a sum. `ended`: the kinds of those that were gone in a later reading. `strange`: of those that came without
// having been started since, or whose counter ran backwards.
export const bornAt = key => Number(key.split(' ')[1]);
const ROUNDED = SECOND;   // (macOS tells a process' start in whole seconds)
export function spent(readings, of, count) {
  const kinds = {}, ended = [], strange = [];
  for (const [i, now] of readings.entries()) {
    if (!i) continue;
    const before = new Map(of(readings[i - 1]).map(p => [p.key, p])), after = new Map(of(now).map(p => [p.key, p]));
    for (const [key, p] of before) if (!after.has(key)) ended.push(p.kind);
    for (const [key, p] of after) {
      const was = before.get(key), used = count(p) - (was ? count(was) : 0);
      if (used < 0 || (!was && !(bornAt(key) >= readings[i - 1].wall - ROUNDED))) { strange.push(p.kind); continue; }
      kinds[p.kind] = (kinds[p.kind] ?? 0) + used;
    }
  }
  return { kinds, ended, strange };
}
// Whether the cycles of a process stood still while it worked by the time it has used: then it isn't its cycles that are in the list.
const STOOD_STILL = 0.1;
const standStill = (readings, of) => readings.slice(1).some((now, i) => {
  const before = new Map(of(readings[i]).map(p => [p.key, p]));
  return of(now).some(p => { const was = before.get(p.key); return was && p.cycles === was.cycles && p.seconds - was.seconds > STOOD_STILL; });
});
// How busy the whole computer was between two readings, in points, or null: also when it would have done nothing for longer than there was time. `hz`: how
// many cycles the processor counts in a second, for a computer that is counted in those.
const ROUNDING = 1e-6;
export function busy(a, b, cores, hz = null) {
  if (finite(b.machine.cycles)) {
    const points = 100 * (b.machine.cycles - a.machine.cycles) / hz / ((b.t - a.t) / SECOND);
    return hz > 0 && points >= 0 && points <= 100 * cores * (1 + LIMITS.counters) ? points : null;
  }
  const all = b.machine.all - a.machine.all, idle = b.machine.idle - a.machine.idle;
  return all > 0 && idle >= 0 && idle <= all * (1 + ROUNDING) ? 100 * cores * (1 - Math.min(1, idle / all)) : null;
}
// The same without what the compositor did of it.
export function besideTheCompositor(a, b, cores, hz) {
  const all = busy(a, b, cores, hz), used = of => b.compositor[of] - a.compositor[of];
  return all === null || !a.compositor || !b.compositor ? all : all - 100 * (b.compositor.cycles === null ? used('seconds') : used('cycles') / hz) / ((b.t - a.t) / SECOND);
}
// Whether the computer counted for all its cores together as much time as passed between two readings: else it is another time than that of the processes.
const fitsTheTime = (a, b, cores, limits) => { const all = b.machine.all - a.machine.all, passed = cores * (b.t - a.t) / SECOND; return Math.abs(all - passed) <= limits.counters * passed; };
// Whether a process stands for two things somewhere: a number is there once in each list, and each process is of the same kind in all of them. (One that is
// listed twice with everything the same is no other one, and counts once.)
function isMixedUp({ readings, memory }) {
  const kinds = new Map();
  for (const list of [...readings.map(r => [r.compositor, ...r.app ?? []].filter(Boolean)), ...memory?.earlier ?? [], memory?.processes ?? []]) {
    const there = new Map();
    for (const p of list) {
      const pid = p.key.split(' ')[0], all = JSON.stringify(p);
      if ((there.get(pid) ?? all) !== all || (kinds.get(p.key) ?? p.kind) !== p.kind) return true;
      there.set(pid, all);
      kinds.set(p.key, p.kind);
    }
  }
  return false;
}
// How many cycles a second a turn's are converted by: the middle of what was measured right before and right after it.
function rateIn({ rates }) {
  const known = rates.map(r => r.hz).filter(finite);
  return known.length === rates.length && known.length ? { hz: sum(known, hz => hz) / known.length, apart: (Math.max(...known) - Math.min(...known)) / Math.max(...known) }
    : { why: 'how fast the processor counts its cycles could not be measured' };
}

// The app alone is a small part of it: without its pages' processes a number would look right and be far too low.
const isWhole = processes => ['app', 'page'].every(kind => processes.some(p => p.kind === kind));
export const NOT_WHOLE = "not all of the app's processes were found";

// A turn's numbers: { processor, kinds, compositor, computer, others } in points, { memory, set, memories: of each kind, most } in bytes, { frames } a
// second on the first screen, and { pages }: what each page's own process used, in points, the busiest first; each null where it can't be told, and then `whys` has the reason under the same name. Besides
// { hz, apart: how much of it lies between the rates before and after }, and what spent() says of the app, { ended, strange }.
export function numbersOf(turn, limits = LIMITS) {
  const { readings, cores, memory, log } = turn, runs = log !== null, whys = {};
  const found = { processor: null, kinds: {}, compositor: null, computer: null, others: null, memory: null, most: null, set: null, memories: {}, frames: null, pages: null, hz: null, apart: 0, ended: [], strange: [], whys };
  const not = (names, why) => { for (const name of names) whys[name] ??= why; };
  const mixedUp = isMixedUp(turn), MIXED_UP = 'the system lists one process as two', STUCK = 'the system counted no cycles of a process that worked';
  if (mixedUp) not(['processor', 'compositor', 'memory', 'most', 'set'], MIXED_UP);
  const failed = readings.length < 2 ? 'nothing was counted' : readings.find(r => r.why)?.why;
  if (failed) not(['processor', 'compositor', 'computer', 'others'], failed);
  else {
    const [first, last] = [readings[0], readings.at(-1)], seconds = (last.t - first.t) / SECOND;
    const inCycles = readings.some(r => finite(r.machine.cycles) || [r.compositor, ...r.app].some(p => p && p.cycles !== null)), rate = inCycles ? rateIn(turn) : { hz: null };
    const count = p => (inCycles ? p.cycles ?? NaN : p.seconds), points = used => (rate.why ? null : 100 * (inCycles ? used / rate.hz : used) / seconds);
    Object.assign(found, { hz: rate.hz ?? null, apart: rate.apart ?? 0 });
    if (!fitsTheTime(first, last, cores, limits)) not(['computer', 'others'], 'the computer counted another time than the one that passed');
    else found.computer = busy(first, last, cores, rate.hz);
    if (found.computer === null) not(['computer', 'others'], (finite(first.machine.cycles) && rate.why) || 'the system does not say how busy the computer is');
    if (runs && !mixedUp) {
      const { kinds, ended, strange } = spent(readings, r => r.app, count), all = points(sum(Object.values(kinds), v => v));
      Object.assign(found, { ended, strange });
      if (!readings.every(r => isWhole(r.app))) not(['processor'], NOT_WHOLE);
      else if (inCycles && standStill(readings, r => r.app)) not(['processor'], STUCK);
      else if (finite(all)) {
        found.processor = all;
        found.kinds = Object.fromEntries(Object.entries(kinds).map(([kind, used]) => [kind, points(used)]));
        const before = new Map(first.app.map(p => [p.key, p])), pages = new Map(last.app.filter(p => p.kind === 'page').map(p => [p.key, p]));   // (each process once)
        if (!ended.length && !strange.length) found.pages = [...pages].map(([key, p]) => points(count(p) - (before.has(key) ? count(before.get(key)) : 0))).sort((a, b) => b - a);
      }
      else not(['processor'], rate.why ?? "the system does not say how much of the processor the app's processes used");
    }
    if (!mixedUp && readings.every(r => r.compositor)) {
      const { kinds, ended, strange } = spent(readings, r => [r.compositor], count), used = points(kinds.compositor ?? 0);
      if (ended.length || strange.length) not(['compositor'], "the system's compositor was started anew");
      else if (inCycles && standStill(readings, r => [r.compositor])) not(['compositor'], STUCK);
      else if (finite(used)) found.compositor = used;
      else not(['compositor'], rate.why ?? 'the system does not say how much its compositor works');
    } else not(['compositor'], 'the system does not say what its compositor uses');
    if (found.computer !== null && found.compositor !== null && (!runs || found.processor !== null)) found.others = found.computer - found.compositor - (found.processor ?? 0);
    else not(['others'], 'what other programs did is not known without the numbers of the app, its compositor and the whole computer');
  }
  if (runs) {
    // A page clears up by itself now and then, and has much more right before than after. So of all the times that its memory was read the one in the middle counts.
    const lists = mixedUp || !memory || memory.why ? [] : [...memory.earlier ?? [], memory.processes].map(list => [...new Map(list.map(p => [p.key, p])).values()]);   // (each process once)
    const isThere = of => lists.length > 0 && lists.flat().every(p => finite(p[of])), sums = (of, is = () => true) => lists.map(list => sum(list.filter(is), p => p[of]));
    if (!memory?.why && !(lists.length && lists.every(isWhole))) not(['memory', 'most', 'set'], NOT_WHOLE);   // (or what was said before)
    else {
      if (isThere('memory')) {
        found.memory = median(sums('memory'));
        found.most = Math.max(...sums('memory'));
        for (const kind of new Set(lists.flat().map(p => p.kind))) found.memories[kind] = median(sums('memory', p => p.kind === kind));
      } else not(['memory', 'most'], memory.why ?? 'the system does not say how much memory the app has');
      if (isThere('set')) found.set = median(sums('set')); else not(['set'], memory.why ?? 'the system does not say how much of its memory is in the working set');
    }
    const page = log.pages[0], seconds = (turn.to - turn.from) / SECOND;
    if (page && seconds > 0) found.frames = page.frames / seconds; else not(['frames'], 'the app has no log of its frames');
  }
  return found;
}

// ---------- what the app's log proves ----------
// What a page said of its snow each time (`counts` in engine/weather/index.js; null: there is no weather): { looks: how often it said so, none: how often there was none, falls, lies: how often flakes were in the air and how
// often some lay, big: whether it was a big snowfall once, flakes: the middle of how many, high: how high it was drawn at its highest, [least, most] in the page's pixels, drawn: how many pictures of it were made }.
function snowIn(looks) {
  const there = looks.filter(Boolean), high = there.map(s => s.high).filter(finite);
  return { looks: looks.length, none: looks.length - there.length, falls: there.filter(s => s.flakes > 0).length, lies: there.filter(s => s.heaps > 0 && !(s.high <= 0)).length, big: there.some(s => s.big),
    flakes: there.length ? median(there.map(s => s.flakes)) : 0, high: high.length ? [Math.min(...high), Math.max(...high)] : null, drawn: there.length ? there.at(-1).strips - there[0].strips : 0 };
}
// What the log says of the time that counts, for every page: nothing of it is kept but this. `perMs`: how many ticks of the log's
// clock (`qpc`) are a millisecond. Returns
//   pages     a page for each screen, the first one first: { ever, always: who was there in any line and in all of them, asleep, awake:
//             who was so in any line, paused, stopped: paused in some line and in all of them, lines, silence: the longest time without one, null when there is none, frames, still: the longest time
//             without a frame, work: how long the page's own scripts worked for them, in ms, power: the power modes its frames were planned for, covered: whether something filled that screen, snow: snowIn() }
//   modes     the modes that were on, hidden: whether everybody was all the time, by "Hide everyone"
//   restarts  how many pages were started anew, failed: who stopped with an error, errors: how many it noted
//   screens   whether the app heard of other screens, session: what it heard of the session meanwhile
export function evidenceIn(entries, { perMs, from, to, until }) {
  // (The page says every 2 s how much there is of it, also when nobody is there and when nothing is drawn.)
  const inLog = fromSystem(entries), [begin, end, last] = [from, to, until].map(t => inLog(t * perMs));
  const of = kind => entries.filter(e => e.kind === kind), named = id => word(id, 'somebody else'), within = e => e.t > begin && e.t <= last;
  // What held when it began, and every change since then.
  const through = list => [...[list.findLast(e => e.t <= begin)].filter(Boolean), ...list.filter(within)];
  const nothing = { ever: [], always: [], asleep: [], awake: [], paused: false, stopped: false, lines: 0, silence: null, frames: 0, still: null, work: 0, power: [], covered: false, snow: snowIn([]) };
  const labels = new Map(of('overlay').map(e => [e.overlay, e.primary]));
  const pages = [...labels].sort(([a, first], [b, second]) => second - first || a.localeCompare(b, 'en', { numeric: true })).map(([label]) => {
    const where = through(of('where').filter(e => e.overlay === label));
    if (!where.length) return nothing;
    const there = where.map(e => e.companions.map(c => named(c.id))), ever = [...new Set(there.flat())];
    const who = is => [...new Set(where.flatMap(e => e.companions.filter(is).map(c => named(c.id))))];
    const drawn = fromPage(entries, label).frames, frames = drawn.filter(f => f.at > begin && f.at <= end);
    return {
      ever, always: ever.filter(id => there.every(ids => ids.includes(id))), asleep: who(c => c.asleep), awake: who(c => !c.asleep),
      paused: where.some(e => e.paused), stopped: where.every(e => e.paused), lines: where.length, silence: longest([Math.min(begin, where[0].t), ...where.map(e => e.t), last]),
      frames: frames.length, still: longest([begin, ...frames.map(f => f.at), end]), work: sum(frames, f => sum(PARTS, part => f.ms[part])), power: [...new Set(frames.map(f => word(f.mode, 'another')))],
      covered: through(of('fullscreen').filter(e => e.overlay === label)).some(e => e.on),
      snow: snowIn(through(of('timing').filter(e => e.overlay === label && e.snow !== undefined)).map(e => e.snow)),
    };
  });
  const begun = new Map(), paused = through(of('paused'));
  for (const e of of('attach')) begun.set(e.overlay, (begun.get(e.overlay) ?? 0) + 1);
  return {
    pages, modes: [...new Set(through(entries.filter(e => (e.kind === 'attach' || e.kind === 'mode') && e.mode)).map(e => word(e.mode, 'another')))],
    restarts: Math.max(sum([...begun.values()], n => n - 1), of('page_gone').length), failed: [...new Set(of('failed').map(e => named(e.id)))], errors: of('error').length,
    hidden: paused[0]?.t <= begin && paused.every(e => e.paused), screens: of('monitors').length > 1, session: of('session').filter(within).map(e => e.event).filter(e => typeof e === 'string').map(e => word(e, 'another')),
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
const meant = (row, i) => row.screens[i] ?? [], screenOf = i => (i ? `screen ${i + 1}` : 'the first screen');

// In the order in which they are told. `of({ turn, numbers, row, seen, whole, setup, times, limits, power, zero, first })` says in words what
// happened, or nothing: `seen` are the looks, `whole` whether they cover all of the time, `zero` what other programs did in a turn without the app
// that nothing spoiled (`noZero`: there were such turns, and each was spoiled), `first` the first turn's { hz, speed }, `gap` the longest time between two turns of the block,
// `power` what the plan wants. 'disturbed': something else went on than was to be measured. 'not proven': nobody can say whether it did. Both count the same.
// `stays`: to play that turn again doesn't help.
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
    `other programs worked more than without the app: by ${Math.round(numbers.others - zero)} % of a core` },
  { name: 'besides', kind: DISTURBED, of: ({ turn }) => turn.readings.some(r => r.besides > 0) && 'another Companions ran too' },
  // By the app.
  { name: 'app', kind: DISTURBED, of: ({ turn }) => turn.problems.length > 0 && `the app: ${[...new Set(turn.problems.map(reasonOf))].join('; ')}` },
  { name: 'ended', kind: DISTURBED, of: ({ numbers }) => numbers.ended.length > 0 && `incomplete: a process of the app ended meanwhile (${names(numbers.ended.map(partOf))})` },
  { name: 'restarted', kind: DISTURBED, of: ({ turn }) => turn.log?.restarts > 0 && 'a page of the app was started anew' },
  { name: 'who', kind: DISTURBED, of: ({ turn, row }) => {
    for (const [i, page] of (turn.log?.pages ?? []).entries()) {
      if (!page.lines) continue;
      const missing = meant(row, i).filter(id => !page.always.includes(id)), more = page.ever.filter(id => !meant(row, i).includes(id)), on = screenOf(i);
      if (missing.length || more.length) return [missing.length && `${names(missing)} ${missing.length > 1 ? 'were' : 'was'} not on ${on} all the time`, more.length && `${names(more)} ${more.length > 1 ? 'were' : 'was'} on ${on} too`].filter(Boolean).join(', and ');
    }
    return turn.log?.failed.length > 0 && `${names(turn.log.failed)} stopped with an error`;
  } },
  { name: 'asleep', kind: DISTURBED, of: ({ turn, row }) => {
    const wrong = (turn.log?.pages ?? []).flatMap(p => (row.asleep ? p.awake : p.asleep));
    return wrong.length > 0 && `${names(wrong)} ${row.asleep ? 'did not sleep all the time' : 'slept'}`;
  } },
  { name: 'paused', kind: DISTURBED, of: ({ turn, row }) => (turn.log?.pages.some(p => (p.paused && !row.unseen) || p.covered) || turn.log?.session.length > 0) && 'the companions were paused, or something filled the whole screen' },
  { name: 'mode', kind: DISTURBED, of: ({ turn, row }) => turn.log?.modes.some(mode => mode !== row.mode) && `the mode was ${names(turn.log.modes)}, not ${row.mode}` },
  { name: 'still', kind: DISTURBED, of: ({ turn, row, limits }) => {
    const still = (turn.log?.pages ?? []).filter((p, i) => p.lines && !row.asleep && !row.unseen && meant(row, i).length && p.still > limits.still);
    return still.length > 0 && `no frame was drawn for ${whole(Math.max(...still.map(p => p.still)))}`;
  } },
  { name: 'big', kind: DISTURBED, of: ({ turn, row }) => row.weather === 'snow' && turn.log?.pages.some(p => p.snow?.big) && 'it was a big snowfall for a while' },
  // By the measurement itself.
  { name: 'short', kind: DISTURBED, of: ({ turn, times, limits }) => {
    if (Math.abs(turn.to - turn.from - times.counted) > limits.short) return `${whole(turn.to - turn.from)} were counted instead of ${whole(times.counted)}`;
    const off = Math.max(0, ...turn.readings.map((r, i, { length }) => (r.why ? 0 : Math.abs(r.t - turn.from - times.counted * i / (length - 1)))));
    return off > limits.short && `a reading of what the processes use came ${secs(off)} beside its time`;
  } },
  { name: 'late', kind: DISTURBED, of: ({ turn, times, limits }) => {
    if (finite(turn.begun) && Math.abs(turn.begun - times.from) > limits.late) return `the processor's work was counted from the age of ${whole(turn.begun)} on instead of ${whole(times.from)}`;
    return finite(turn.memory?.to) && Math.max(Math.abs(turn.memory.from - times.memory), Math.abs(turn.memory.to - times.memory)) > limits.late &&
    `the memory was read at the age of ${whole(turn.memory.to)} instead of ${whole(times.memory)}`;
  } },
  { name: 'hole', kind: UNPROVEN, of: ({ seen, whole: all, limits }) => {
    if (!all) return 'the computer was not watched all the time';
    // (One of the two clocks can stand still while the computer sleeps. Nobody sets the other back but by hand, or the system that was told the right time.)
    const hole = longest(seen.map(l => l.t)), jumps = seen.slice(1).map((l, i) => l.wall - seen[i].wall - (l.t - seen[i].t)), on = Math.max(0, ...jumps), back = Math.max(0, ...jumps.map(j => -j));
    return (Math.max(hole, on) > limits.hole && `nobody watched the computer for ${secs(Math.max(hole, on))}, or it slept`) || (back > limits.hole && `the computer's clock was set back by ${secs(back)}`);
  } },
  { name: 'skewed', kind: UNPROVEN, of: ({ turn, limits }) => {
    const took = Math.max(0, ...turn.readings.map(r => r.took ?? 0));
    return took > limits.skew && `the processes and the whole computer were not read at one moment: it took ${secs(took)}`;
  } },
  { name: 'unseen', kind: UNPROVEN, of: ({ seen }) => {
    const not = Object.entries(WATCHED).filter(([, { is }]) => seen.some(l => !is(l))).map(([, { name }]) => name);
    return not.length > 0 && `the system does not say ${not.join(', ')}`;
  } },
  { name: 'strange', kind: UNPROVEN, of: ({ numbers }) => numbers.strange.length > 0 && `a process of the app was not listed from the start, or its counter ran backwards (${names(numbers.strange.map(partOf))})` },
  { name: 'against', kind: UNPROVEN, of: ({ numbers, limits }) => finite(numbers.others) && numbers.others < -limits.against && 'the numbers contradict each other: the app and the compositor worked more than the whole computer' },
  { name: 'alone', kind: UNPROVEN, of: ({ numbers }) => numbers.others === null && `whether other programs worked is not known: ${numbers.whys.others}` },
  { name: 'unmeasured', kind: UNPROVEN, stays: true, of: ({ row, noZero }) => noZero && row.screens && 'what other programs do by themselves is not known, as each turn without the app was disturbed' },
  { name: 'broken', kind: UNPROVEN, stays: true, of: ({ gap, limits }) => gap > limits.broken && `the block was broken off for ${gap < 2 * HOUR ? `${Math.round(gap / MINUTE)} min` : `${Math.round(gap / HOUR)} h`}, and its turns belong to one stretch of time` },
  // (A turn from before the log told of snow has no `snow`. That proves nothing where it is to snow; where it is not, the weather was switched off.)
  { name: 'snow', kind: UNPROVEN, of: ({ turn, row }) => {
    for (const [i, { lines, snow }] of (turn.log?.pages ?? []).entries()) {
      if (!lines || (!snow && row.weather !== 'snow')) continue;
      if (!snow?.looks) return "the app's log does not say whether it snowed";
      if (row.weather !== 'snow') { if (snow.none < snow.looks) return `there was snow on ${screenOf(i)}`; continue; }
      const not = [snow.falls < snow.looks && 'fell', snow.lies < snow.looks && 'lay'].filter(Boolean);
      if (not.length) return `no snow ${not.join(' or ')} on ${screenOf(i)} ${snow.falls || snow.lies ? 'for a while' : 'at any time'}`;
    }
  } },
  // (A page that nobody can see says something only now and then, as the system lets it: but one that went on would say so, and no line of it may. What the app itself notes comes at once.)
  { name: 'seen', kind: UNPROVEN, of: ({ turn, row, limits }) => {
    if (!row.unseen || !turn.log) return false;
    if (row.unseen === 'hidden' && !turn.log.hidden) return "the app's log does not say that everybody was hidden all the time";
    const drawn = Math.max(0, ...turn.log.pages.map(p => p.frames));
    return (turn.log.pages.some(p => p.lines && !p.stopped) && 'the companions were not paused all the time') || (drawn > limits.unseen && `${drawn} frames were drawn that nobody could see`);
  } },
  { name: 'silent', kind: UNPROVEN, of: ({ turn, row, setup, limits }) => {
    if (!turn.log) return false;
    const { pages, modes } = turn.log;
    if (pages.length !== setup.screens.length) return `the app's log has ${pages.length} pages for ${setup.screens.length} ${setup.screens.length === 1 ? 'screen' : 'screens'}`;
    if (!modes.length) return "the app's log does not say the mode";
    if (pages.some(p => !p.lines)) return "the app's log does not say who was there";
    const silence = Math.max(...pages.map(p => p.silence));
    return !row.unseen && silence > limits.silent && `the app's log does not say for ${secs(silence)} who was there`;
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

// The longest time between the end of a turn and the beginning of the next one, by the clock that goes on also while the computer is off.
function longestBreak(turns) {
  const spans = turns.map(t => [...t.looks, ...t.readings].map(one => one.wall).filter(finite)).map(walls => [Math.min(...walls), Math.max(...walls)]);
  return Math.max(0, ...spans.slice(1).map(([begin], i) => begin - spans[i][1]).filter(finite));
}
// The turns of one block in the order they were played, each { turn, numbers, marks: [{ name, kind, what, stays }] }. How fast the computer is goes by the
// first of them, and what other programs do by the last one without the app that nothing spoiled, or by the next one when there was none yet.
export function judged(turns, { rows = ROWS, setup, times, power, limits = LIMITS }) {
  const all = turns.map(turn => ({ turn, numbers: numbersOf(turn, limits), row: rows[turn.row], ...seenIn(turn) })), gap = longestBreak(turns), first = all.length ? { hz: all[0].numbers.hz, speed: all[0].turn.speed } : null, zeros = [];
  const marksOf = (one, more) => SPOILS.flatMap(({ name, kind, stays = false, of }) => {
    const what = of({ ...one, setup, times, limits, power, first, gap, ...more });
    return what ? [{ name, kind, what, stays }] : [];
  });
  for (const [i, one] of all.entries()) if (!one.row.screens) {
    one.marks = marksOf(one, { zero: zeros.at(-1)?.others ?? null, noZero: false });
    if (one.marks.every(m => m.name === 'broken') && one.numbers.others !== null) zeros.push({ i, others: one.numbers.others });
  }
  const noZero = !zeros.length && all.some(one => !one.row.screens);
  return all.map((one, i) => ({ turn: one.turn, numbers: one.numbers,
    marks: one.marks ?? marksOf(one, { zero: (zeros.findLast(z => z.i < i) ?? zeros.find(z => z.i > i))?.others ?? null, noZero }) }));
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
  { id: 'most', name: 'Memory at most', show: mb, by: tenths },
];
const measures = system => MEASURES.filter(m => !m.only || m.only === system), nameOf = (m, system) => m.name[system] ?? m.name;
const valueOf = (m, { numbers, turn }) => (m.of ? m.of(numbers, turn.cores) : numbers[m.id]), whyOf = (m, { numbers }) => numbers.whys[m.why ?? m.id];

// A block's rows in the order of the plan, each { id, places, readings }: the turn that counts at each of its places, with `tries`, how often it was played, or null where
// none was; and the same without those.
export function readingsOf(plan, turns) {
  return [...new Set(plan.turns)].map(id => {
    const places = plan.turns.flatMap((row, i) => {
      const own = turns.filter(({ turn }) => turn.place === i + 1 && turn.row === id);
      return row !== id ? [] : own.length ? [{ ...own.at(-1), tries: own.length }] : [null];
    });
    return { id, places, readings: places.filter(Boolean) };
  });
}
// How much more one row has than another, of their two readings each: { by }, or { why } there is nothing to tell. Only when it is
// larger than what the two readings of either row lie apart: with Z that is what the computer did by itself.
export function compared(measure, one_, other) {
  const all = [...other, ...one_];
  if (all.length !== 4) return { why: 'not read' };
  if (all.some(r => r.marks.length)) return { why: 'disturbed' };
  const values = all.map(r => valueOf(measure, r));
  if (!values.every(finite)) return { why: 'not read' };
  const { by, told } = difference(values.slice(0, 2), values.slice(2));
  return told ? { by } : { why: 'too small to tell' };
}

// ---------- the setup ----------
// The system's own version, as people know it: `release` and `version` are what Node says (os.release(), os.version()), `product` is what sw_vers says on macOS, or null.
// The kernel has a number of its own on macOS; and Windows 11 still calls itself 10, a server by its year.
export function releaseOf({ system, release, version = '', product = null }) {
  if (system === 'macOS') return product && /^\d+(\.\d+)*$/.test(product) ? product : `with the kernel ${release}`;
  const build = Number(release.split('.')[2]), server = version.match(/\bServer \d{4}\b/)?.[0];
  return `${server ?? (build >= 22000 ? '11' : release.split('.')[0])}${build ? `, build ${build}` : ''}`;
}
// { system: 'macOS' or 'Windows', release: releaseOf(), arch, chip, cores, memory (bytes), screens, power: { ac, saver }, animations, app: { sha256, commit }, plan, times }.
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
    setup.power.ac !== onMains && [setup.power.ac === null ? 'The system does not say whether the plug is in' : `The plug is ${onMains ? 'out' : 'in'}`, `the plug has to be ${onMains ? 'in' : 'out'}`],
    setup.power.saver && ['The energy saver is on', 'the energy saver has to be off'],
    plan.screens && setup.screens.length !== plan.screens && [`This plan is for ${plan.screens} screens, and here ${setup.screens.length === 1 ? 'is one' : `are ${setup.screens.length}`}`, `it takes ${plan.screens} screens`],
  ].filter(Boolean);
}
// ---------- the table ----------
const aboutComputer = s => [`${s.system} ${s.release} (${s.arch}), ${s.chip}, ${s.cores} cores, ${Math.round(s.memory / 1e9)} GB of memory`,
  `${s.screens.length === 1 ? 'One screen' : `${s.screens.length} screens`}: ${s.screens.map(size).join(', ')}`,
  `The plug is ${s.power.ac ? 'in' : 'out'}${s.power.saver ? ', the energy saver is on' : ''}. ${s.animations === null ? 'The system does not say whether it shows animations' : s.animations ? 'The system shows animations' : 'The system shows no animations: companions move less for who wants less motion'}`];
// The readings of a row, `of(reading)` of each. (Of one that isn't there a line below says so.)
const cellsOf = (readings, of, show) => (!readings.length ? '–' : readings.map(r => {
  const v = of(r);
  return !finite(v) ? '–' : r.marks.length ? `(${show(v)})` : show(v);
}).join(' · '));
const signed = (v, show) => (/[1-9]/.test(show(Math.abs(v))) ? `${v < 0 ? '−' : '+'}${show(Math.abs(v))}` : 'too small to tell');
const nth = ['1st', '2nd'];

// What a turn rests on, in a few words each.
function evidence({ turn }, row, screens) {
  const { seen } = seenIn(turn), watched = `${seen.length} looks, at most ${secs(longest(seen.map(l => l.t)))} apart`;
  if (!turn.log) return ['nobody', '–', '–', '–', watched, '–'];
  const { pages, modes } = turn.log, who = pages.map((p, i) => `${i ? `screen ${i + 1}` : 'first screen'}: ${p.always.length ? names(row.screens[i]?.filter(id => p.always.includes(id)) ?? p.always) : 'nobody'}`).join('; ');
  const slept = pages.flatMap(p => p.asleep), page = pages[0], stopped = pages.every(p => p.stopped);
  return [who || '–', names(modes) || '–', !page ? '–' : `${slept.length ? `${names(slept)} slept` : 'all awake'}${stopped ? `, paused all the time${turn.log.hidden ? ' by "Hide everyone"' : ''}` : pages.some(p => p.paused) ? ', paused' : ', never paused'} in ${sum(pages, p => p.lines)} lines; ${page.frames.toLocaleString('en')} frames, at most ${finite(page.still) ? secs(page.still) : '–'} without one${pages.length < screens.length ? ' (not every screen has a page)' : ''}`,
    pages.map((p, i) => (pages.length > 1 ? `${screenOf(i)}: ` : '') + snowOn(p.snow)).join('; ') || '–', watched, finite(turn.memory?.to) ? secs(turn.memory.to) : '–'];
}
const snowOn = snow => (!snow?.looks ? 'the log does not say' : snow.none === snow.looks ? 'none' : `${Math.round(snow.flakes)} flakes, ${snow.high ? `up to ${snow.high.map(Math.round).filter((v, i, all) => all.indexOf(v) === i).join(' to ')} px high` : 'nobody knows how high'}, drawn anew ${snow.drawn} times, seen in ${snow.falls} of ${snow.looks} lines`);

// What can be told to somebody of a row, in one line: from where to where its turns go that nothing spoiled, and nothing in between.
function inOneLine(row, readings, zeros, cores) {
  const good = readings.filter(r => !r.marks.length && finite(r.numbers.memory) && finite(r.numbers.processor));
  if (!good.length) return `${row.name}: nothing can be told, as no turn of it counts`;
  const range = (of, show) => { const all = good.map(r => of(r.numbers)), ends = [...new Set([Math.min(...all), Math.max(...all)].map(v => show(v).replace(/ (MB|%)$/, '')))]; return ends.join(' to '); };
  const { by } = compared(MEASURES.find(m => m.id === 'compositor'), readings, zeros);
  return `${row.name}: ${range(n => n.memory, mb)} MB of memory and ${range(n => n.processor, percent)} % of one core, which is ${range(n => n.processor / cores, percent)} % of the computer${good.length < readings.length || good.length < 2 ? ' (from one turn only)' : ''}${
    by >= 0.05 ? `; the system itself then works ${percent(by)} of one core more than without the app` : ''}`;
}

// results: { setup, rows, calm: { waited (ms), calm } or null, blocks: { id: { turns } } }; plan: one of PLANS. In Markdown.
export function tableOf({ setup, calm = null, blocks }, plan) {
  const { system, times, rows = ROWS } = setup, out = ['# What the app needs on this computer', ''], usual = timesOf(plan).counted, theirs = plan.blocks.flatMap(b => b.turns).map(id => rows[id]);
  if (times.counted < usual) out.push(`⚠️ **This is a try with shortened turns (${whole(times.counted)} counted instead of ${whole(usual)}), not a measurement.**`, '');
  out.push(...[
    `The app: built from commit ${setup.app.commit}; SHA-256 of its program ${setup.app.sha256}`, ...aboutComputer(setup),
    `${plan.about}. Each turn counted for ${whole(times.counted)} from ${whole(times.from)} after the start on`,
    `The memory was read ${times.parts + 2} times from then until ${whole(times.memory)} after the start: the middle one counts, as a page clears up by itself now and then. "Memory at most" is the largest one`,
    ...(theirs.some(row => row.weather === 'snow') ? [`Snow falls without a break, and it also lies along the bottom of the screen, which is a switch in the settings: with no window open it would lie nowhere else${setup.screens.length > 1 ? '. It snows on each screen, also where nobody is' : ''}`] : []),
    ...(plan.notes ?? []),
    'The app kept a log meanwhile of who is there and of its frames. An installed one does not, so its own numbers have that in them',
    ...(system === 'Windows' ? ['Everything on the computer is what all processes used together, in the same cycles as the app. What Windows does for devices in between (interrupts) is in no process, and what a program did that came and went between two looks is missing. Task Manager counts in another way, which has changed from one Windows to the next, so its number can be higher or lower'] : []),
    ...(calm && !calm.calm ? [`⚠️ The computer was not calm before the first turn: it was begun after ${Math.round(calm.waited / MINUTE)} min all the same`] : []),
  ].map(text => `- ${text}.`), '');

  const columns = measures(system);
  for (const block of plan.blocks) {
    const played = blocks[block.id];
    if (!played) { out.push(`Block ${block.id} (${block.turns.join(' · ')}) was not played to its end, so nothing of it is told.`, ''); continue; }
    const turns = judged(played.turns, { rows, setup, times, power: plan.power }), found = readingsOf(block, turns), of = id => found.find(r => r.id === id).readings;
    out.push(`## Block ${block.id}: ${block.turns.join(' · ')}`, '', 'Both readings of each row, in the order of time.', '',
      line(['', ...columns.map(m => nameOf(m, system))]), line(['---', ...columns.map(() => '---:')]),
      ...found.map(({ id, readings }) => line([rows[id].name, ...columns.map(m => (!rows[id].screens && !m.inZ ? '–' : cellsOf(readings, r => valueOf(m, r), m.show)))])), '');

    const kinds = Object.keys(PART).filter(kind => turns.some(({ numbers }) => kind in numbers.kinds || kind in numbers.memories)), ran = found.filter(({ id }) => rows[id].screens);
    if (kinds.length) {
      out.push('By part: memory, and % of one core.', '', line(['', ...kinds.map(partOf)]), line(['---', ...kinds.map(() => '---:')]),
        ...ran.flatMap(({ id, readings }) => [line([`${rows[id].name}, memory`, ...kinds.map(kind => cellsOf(readings, r => r.numbers.memories[kind], mb))]), line([`${rows[id].name}, processor`, ...kinds.map(kind => cellsOf(readings, r => r.numbers.kinds[kind], percent))])]), '');
    }

    const pairs = [...ran.map(({ id }) => [id, 'Z']), ...block.compare], told = pairs.map(([a, b]) => [`${rows[a].name} − ${rows[b].name.toLowerCase()}`, ...columns.map(m => {
      if (!rows[b].screens && !m.inZ) return '–';
      const { by, why } = compared(m, of(a), of(b));
      return why ?? signed(by, m.by);
    })]);
    out.push('Differences: only where one is larger than what the two readings of each row lie apart.', '', line(['', ...columns.map(m => nameOf(m, system))]), line(['---', ...columns.map(() => '---:')]), ...told.map(line), '');

    out.push('In one line each, of the turns that count:', '', ...ran.map(({ id, readings }) => `- ${inOneLine(rows[id], readings, of('Z'), setup.cores)}.`), '');

    // (Only where there is more than one: else it is all in the first table.)
    const screens = setup.screens.map((_, i) => i), onScreen = i => r => r.turn.log?.pages[i] && { ...r.turn.log.pages[i], seconds: (r.turn.to - r.turn.from) / SECOND };
    if (screens.length > 1) {
      const own = readings => readings.map(r => (!r.numbers.pages ? '–' : `${r.marks.length ? '(' : ''}${r.numbers.pages.map(percent).join(' + ')}${r.marks.length ? ')' : ''}`)).join(' · ') || '–', apart = ran.some(({ readings }) => readings.some(r => r.numbers.pages?.length > 1));
      out.push(`By screen: frames a second, and how long the page's own scripts worked for them, in % of one core. What the system does to show them is not in that.${apart ? " Each screen has a page with a process of its own, which has both in it; the system does not say which is whose, so the busiest stands first." : ''}`, '',
        line(['', ...screens.flatMap(i => [`Frames, ${screenOf(i)}`, `Scripts, ${screenOf(i)}`]), ...(apart ? ["Each page's process"] : [])]), line(['---', ...screens.flatMap(() => ['---:', '---:']), ...(apart ? ['---:'] : [])]),
        ...ran.map(({ id, readings }) => line([rows[id].name, ...screens.flatMap(i => [cellsOf(readings, r => { const p = onScreen(i)(r); return p && p.frames / p.seconds; }, one), cellsOf(readings, r => { const p = onScreen(i)(r); return p && p.work / SECOND / p.seconds * 100; }, percent)]), ...(apart ? [own(readings)] : [])])), '');
    }

    const last = new Set(found.flatMap(({ readings }) => readings.map(r => r.turn))), reasons = new Map();
    for (const { id, places } of found) for (const [i, r] of places.entries()) {
      const where = `${rows[id].name}, ${nth[i] ?? i + 1} reading`;
      if (!r) { out.push(`- ${where}: not there, as this turn was not played.`); continue; }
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

    out.push('What each reading rests on.', '', line(['', 'Who was there', 'Mode', 'Awake, and drawn', 'Snow', 'The computer, watched', 'Memory read at the age of']), line(Array(7).fill('---')),
      ...found.flatMap(({ id, places }) => places.flatMap((r, i) => (r ? [line([`${rows[id].name}, ${nth[i] ?? i + 1}`, ...evidence(r, rows[id], setup.screens)])] : []))), '');
  }

  const many = Object.keys(blocks).length;
  out.push(`In brackets: disturbed or not proven, and in no difference. "–": not there, or not read, with the reason. "Too small to tell": the two readings of a row lie further apart than the rows do.${many < SAVING_TAKES ? ` Whether a change to the app saves something takes ${SAVING_TAKES} blocks that say so; there ${many === 1 ? 'is one' : `are ${many}`} here.` : ''}`);
  return `${out.join('\n')}\n`;
}

// ---------- what `check` says ----------
// Of { setup, why: why the app didn't start, or null, turn: one short turn, or null }. Returns { lines, ready }: one line for each thing, and the last one says whether the plan can be played.
export const UNWATCHED = 'The app could not be watched';
const UNREAD = "this can't be read", EVIDENCE = ['pace', 'app', 'ended', 'restarted', 'who', 'asleep', 'paused', 'mode', 'still', 'snow', 'hole', 'strange', 'against', 'silent'];
export function aboutCheck({ setup, why = null, turn = null }, plan, times = GLANCE) {
  const lines = [], against = [], { system } = setup;
  const good = text => lines.push(`✓ ${text}`), bad = (text, because = text) => { lines.push(`✗ ${text}`); against.push(because); }, note = text => lines.push(`· ${text}`);
  for (const text of aboutComputer(setup)) note(text);
  good(`The app was built from commit ${setup.app.commit}`);
  for (const [what, because] of inTheWay(setup, plan)) bad(what, because);
  if (why) bad(why);
  if (turn) {
    const [{ numbers, marks }] = judged([turn], { setup, times, power: plan.power }), { seen } = seenIn(turn);
    for (const { name, is } of Object.values(WATCHED)) if (seen.length && seen.every(is)) good(`The system says ${name}`); else bad(`The system does not say ${name}`);
    if (system === 'macOS') good('macOS says when the computer is too hot'); else note('Windows does not say when the computer is too hot: how fast the processor counts is measured instead');
    for (const m of measures(system)) {
      const v = m.of ? m.of(numbers, turn.cores) : numbers[m.id], name = nameOf(m, system);
      if (finite(v)) good(`${name}: ${m.show(v)}`); else bad(`${name}: ${numbers.whys[m.why ?? m.id]}`, `${UNREAD}: ${name}`);
    }
    const wrong = marks.filter(m => EVIDENCE.includes(m.name));
    if (wrong.length) for (const m of wrong) bad(`${m.what[0].toUpperCase()}${m.what.slice(1)}`, m.what); else good("The app's log proves who was there, the mode, that nobody slept, that it was drawn and that there was no snow");
    for (const m of marks) if (m.name === 'hot' || m.name === 'locked' || m.name === 'display') bad(`${m.what[0].toUpperCase()}${m.what.slice(1)}`, m.what);
    for (const m of marks) if (m.name === 'short' || m.name === 'late') note(`The app took long to start: ${m.what}. Once more, and it may not`);
    if (finite(numbers.others)) note(`Other programs work ${percent(numbers.others)} of one core now. The fewer run, the better`);
  }
  const ready = !against.length;
  return { lines: [...lines, ready ? 'ready' : `not ready, because ${[...new Set(against.map(a => a[0].toLowerCase() + a.slice(1)))].join('; ')}`], ready };
}

// ---------- a try of all of it ----------
// What of a turn isn't a number though the system was asked for it, in words, each once: whatever is made of it later.
function unread({ readings, memory, looks, log }, row) {
  const missing = new Set(), need = (v, what) => { if (!finite(v)) missing.add(what); }, { compositor } = readings[0] ?? {};
  if (readings.some(r => r.why)) missing.add('a whole reading');
  for (const r of readings) if (!r.why) {
    for (const key of ['t', 'wall']) need(r[key], 'when it was read');
    need(r.machine.all, "the computer's time"); need(r.machine.cycles ?? r.machine.idle, 'what the whole computer did');
    for (const p of [r.compositor, ...r.app]) need(p?.cycles ?? (finite(compositor?.cycles) ? null : p?.seconds), `the work of ${p?.kind === 'compositor' || !p ? 'the compositor' : 'each process'}`);
  }
  if (!looks.length) missing.add('a look at the computer');
  if (!row.screens) return [...missing];
  for (const p of memory?.why || !memory ? [{}] : [...memory.earlier ?? [], memory.processes].flat()) need(p.memory, 'the memory of each process');
  if (!log?.pages.length || log.pages.some(p => !p.lines)) missing.add('a line of its log about who was there');
  if (!log?.pages[0]?.frames && !row.unseen) missing.add('a frame');
  if (log?.pages.some(p => p.snow && !p.snow.looks)) missing.add('whether it snowed');
  if (!log?.modes.length) missing.add('the mode');
  return [...missing];
}
// What is wrong with a try (figures-pack.mjs --try), a line for each; none when it works. `check`, `plan` and `again` are { code, text } of three runs of the
// command, the last one the same as the one before; `results` and `table` are what the folder had after the second one, `after` { results, table } after the
// third; `names`: what must stand nowhere. Marks are nothing wrong, as on a computer that is lent out something always goes on, but for those that say a turn wasn't what its row says
// (WAS_IT): that is up to the app and these scripts.
const WAS_IT = ['who', 'asleep', 'mode', 'snow', 'seen'];
export function wrongIn({ check, plan, again, results, table, after, names }) {
  const said = check.text.trimEnd().split('\n').at(-1), wrong = [], turns = Object.values(results?.blocks ?? {}).flatMap(b => b.turns);
  if (!(check.code === 0 && said === 'ready') && !(check.code === 1 && said.startsWith('not ready, because '))) wrong.push(`check ended with ${check.code} and said neither "ready" nor what is in the way`);
  // (What is in the way there is nothing wrong, but that something doesn't work is.)
  for (const what of said.replace('not ready, because ', '').split('; ')) if (what.startsWith(UNREAD) || what.startsWith(UNWATCHED[0].toLowerCase() + UNWATCHED.slice(1))) wrong.push(`check says: ${what}`);
  if (plan.code !== 0) wrong.push(`the plan ended with ${plan.code}`);
  if (!table) wrong.push('there is no table'); else if (!table.includes('This is a try')) wrong.push('the table does not say that it is a try');
  for (const { id, turns: order } of PLANS[results?.setup.plan]?.blocks ?? []) {
    const played = results.blocks[id]?.turns ?? [], told = played.filter(t => t.attempt === 1).map(t => `${t.place} ${t.row}`), again = played.filter((t, i) => t.attempt !== 1 && !(t.attempt === 2 && played[i - 1]?.attempt === 1 && played[i - 1].place === t.place && played[i - 1].row === t.row));
    if (told.join() !== order.map((row, i) => `${i + 1} ${row}`).join() || again.length) wrong.push(`block ${id} has other turns than the plan: ${played.map(t => `${t.row}${t.attempt > 1 ? ' again' : ''}`).join(', ') || 'none'}`);
  }
  if (!turns.length) wrong.push('there are no turns');
  for (const { turns: played } of Object.values(results?.blocks ?? {})) {
    const { setup } = results, all = judged(played, { rows: setup.rows, setup, times: setup.times, power: PLANS[setup.plan]?.power });
    for (const { turn, marks } of all.filter(({ turn }, i) => all[i + 1]?.turn.place !== turn.place)) for (const m of marks) if (WAS_IT.includes(m.name)) wrong.push(`turn ${turn.place} (${turn.row}) was not what it says: ${m.what}`);
  }
  for (const turn of turns) {
    const numbers = numbersOf(turn), row = results.setup.rows[turn.row], ran = Boolean(row.screens), missing = unread(turn, row);
    if (missing.length) wrong.push(`turn ${turn.place} (${turn.row}) lacks ${missing.join(', ')}`);
    for (const m of measures(results.setup.system)) if ((ran || m.inZ) && !finite(valueOf(m, { numbers, turn }))) wrong.push(`turn ${turn.place} (${turn.row}) has no number for "${nameOf(m, results.setup.system)}": ${whyOf(m, { numbers }) ?? 'nobody knows why'}`);
  }
  if (again.code !== 0 || /^Turn \d/m.test(again.text)) wrong.push('the same command again did not find everything played');
  else {
    if (after.table !== table) wrong.push('the same command again made another table');
    if (JSON.stringify(after.results) !== JSON.stringify(results)) wrong.push('the same command again changed the results');
  }
  const all = Object.entries({ 'what check says': check.text, 'what the plan says': plan.text + again.text, 'the results': JSON.stringify(results), 'the table': String(table) });
  for (const [where, text] of all) if (names.some(name => text.toLowerCase().includes(name.toLowerCase()))) wrong.push(`${where} has a name in it that should be nowhere`);
  return wrong;
}
