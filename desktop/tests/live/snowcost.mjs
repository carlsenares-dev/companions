// What the run with snow in turns (snow.mjs) says: what the app and the system's compositor need while snow falls and while
// it lies, beside the turns without weather before and after, and whether the weather did what it should. Numbers and log
// lines in, answers out: no app and no clock, so all of it has tests (tests/live-snow.test.mjs).
//
// Two things are too much whatever the computer: a frame that lying snow asked for, and a picture of a heap that was drawn
// for nothing. What it costs is measured, and measurements scatter: so a turn is compared by the middle one of its minutes,
// and only what is so both times is a finding.
import { LEVELS, RATES } from '../../app/pacing.js';
import { SNOW_WEATHER } from '../../../engine/weather/snow.js';
import { median } from './answering.mjs';
import { at, loadBetween, mb, memoryOf, one, row, sum } from './growth.mjs';
import { aboutCompositor, aboutStall, readStep, rowsOf, stallsIn, unread, wrongIn } from './lag.mjs';
import { aboutRates } from './processes.mjs';
import { AS, RUNS } from './snow.mjs';

const MB = 1e6, MINUTE = 60000, { without, flakes: { per }, calmer } = SNOW_WEATHER;
export const LIMITS = {
  falling: 1 / 4,     // of what the turn without weather before it took, so much more of a core
  memory: 10 * MB,    // more than in that turn
  pictures: 4,        // of one heap a second, while it grows
  // Two measurements of the same thing differ by up to so much of a core (in percent): half a percent on a computer at
  // rest, and a twentieth of all on one that works. Less than that is no difference.
  noise: cpu => Math.max(0.5, cpu / 20),
};

// ---------- the numbers ----------
function minutes(samples, only) {
  const loads = samples.slice(1).map((s, i) => loadBetween(samples[i], s, only));
  return loads.includes(null) ? null : median(loads);
}

// Each turn of one start of the app (snow.mjs): { kind, t: when it began to count, ...lag.mjs readStep()'s part, with the
// load of the middle one of its minutes, touch: snow.mjs's, idle: how long ago the last input was at its end, in ms,
// weather }. `weather` is what the log says of it:
//   looks, other   how often the page said what there is of it, and how often that wasn't this kind of turn
//   flakes, heaps  how many there were, in the middle
//   asked          for how many of the frames it asked for each pace (LEVELS)
//   frames         how many came sooner because of it, or null when the log doesn't say; and in how many `seconds`
//   pictures       how many pictures of heaps were drawn, and of one heap in a second (`each`)
//   asleep         how many companions were, on average
// Only processes that are there in every turn count: the page of a closed settings window is kept by macOS for a while.
export function turnNumbers(step) {
  const log = readStep(step), all = step.turns.flatMap(t => t.samples).map(s => new Set(s.processes.map(p => p.key)));
  const steady = p => all.every(keys => keys.has(p.key));
  return step.turns.filter(t => t.samples.length > 1).map(({ kind, touch, life, samples }) => {
    const from = log.system(life[0].from), to = log.system(life.at(-1).to), during = e => e.t >= from && e.t <= to;
    const looks = log.of('timing', during), counted = log.of('frames', e => during(e) && e.t - e.ms >= from), where = log.of('where', during);
    const asked = looks.map(e => e.weather).join(''), ofEach = count => (looks.length ? median(looks.map(e => count(e.snow))) : 0);
    // (They are counted from when the page made its weather, so again from 0 when it made another.)
    const made = looks.map(e => e.snow?.strips ?? 0), drawn = sum(made.slice(1).map((n, i) => Math.max(0, n - made[i])), n => n);
    const heaps = ofEach(snow => snow?.heaps ?? 0), seconds = looks.length ? (looks.at(-1).t - looks[0].t) / 1000 : 0;
    // (How long ago the last input was at the turn's end, for the system: nobody is there after the test's touch.)
    return { kind, t: from, touch, idle: touch.idle[1] + samples.at(-1).t - touch.t, ...log.part(life, samples.map(s => ({ ...s, processes: s.processes.filter(steady) })), minutes),
      weather: {
        looks: looks.length, other: looks.filter(e => !AS[kind](e.snow)).length, flakes: ofEach(snow => snow?.flakes ?? 0), heaps,
        asked: Object.fromEntries(LEVELS.map(l => [l, asked.split(l[0]).length - 1])),
        frames: counted.length ? sum(counted, e => e.why.weather ?? 0) : null, seconds: sum(counted, e => e.ms) / 1000,
        pictures: drawn, each: heaps && seconds ? drawn / heaps / seconds : 0,
        asleep: where.length ? sum(where, e => e.companions.filter(c => c.asleep).length) / where.length : null,
      } };
  });
}

// The turns without weather before and after the nth: { before, after }, null where there is none.
const beside = (turns, nth) => ({ before: turns.slice(0, nth).findLast(t => t.kind === 'off') ?? null, after: turns.slice(nth + 1).find(t => t.kind === 'off') ?? null });

// ---------- what is wrong ----------
const DOES = { falling: 'while it falls', lying: 'while it lies' };
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

// (With `awake` the app is told at all times that somebody is there, whatever the system says.)
const told = run => RUNS[run].flags.split(',').includes('awake');
// Whether the weather was what the turn is about, by the log: null, or what it was instead.
function otherwise({ kind, weather: { looks, other, flakes, heaps }, pace }, run) {
  const often = `${other} of the ${looks} times the log says so`;
  if (!looks) return 'the log says nothing of the weather';
  if (!other) return null;
  if (kind === 'off') return `it was switched off, but there was still weather, ${often}`;
  if (kind === 'lying') return flakes ? `the snow should only lie, but flakes were falling, ${often}` : `the snow should lie, but ${heaps ? 'it was gone or flakes were falling' : 'there was none'}, ${often}`;
  const work = pace.work ? `; here it worked ${one(pace.work.median)} ms` : '';
  return `it was switched on, but no flake was in the air, ${often} (the app has none ${told(run) ? '' : `after ${without.idle / MINUTE} minutes without input, `}on battery saver${told(run) ? '' : ','} and when its page works over ${without.slow} ms for a frame${work})`;
}
// Whether it's no wonder that no flake fell: for the system the last input was too long ago, though the test had just touched the mouse.
const nobody = ({ kind, idle }, run) => kind === 'falling' && !told(run) && idle > without.idle;

// What the app could know of the person who isn't there, as the system says it. Returns { facts, unmeasured }: lines for the
// report, and what the run can't say because of it.
const ago = ms => (ms < MINUTE ? `${one(ms / 1000)} s` : `${one(ms / MINUTE)} min`);
function aboutMotion(motion, system) {
  if (!motion) return { facts: [], unmeasured: [] };
  const few = `the page is told that less motion is wanted and makes only ${Math.round(100 * per / calmer.per)} of 100 flakes`;
  if (motion.found) return { facts: [`${system} shows animations here, so the page makes all the flakes.`], unmeasured: [] };
  if (motion.on) return { facts: [`${system} showed no animations here, and then ${few}. They were switched on before the app started, so it made all of them, and off again at the end.`], unmeasured: [] };
  return { facts: [], unmeasured: [`what all the flakes cost. ${system} shows no animations here, so ${few}, and they weren't switched on: ${motion.why}`] };
}
function aboutTouch(turns, system) {
  if (!turns.length) return [];
  const longest = i => Math.max(...turns.map(t => t.touch.idle[i])), why = turns.find(t => t.touch.why)?.touch.why;
  return [`The test touched the mouse before each turn. For ${system} the last input was up to ${ago(longest(0))} ago right before that, and up to ${ago(longest(1))} right after it${longest(1) < 1000 ? ': the touch counts' : `: the touch does not count${why ? ` (${why})` : ''}`}.`];
}
// What it did that it must not do, however fast the computer is: a list of texts.
function counts({ kind, weather: { asked, frames, pictures, each, seconds } }) {
  const found = [];
  if (frames === null) found.push('the log does not say why frames came');
  if (kind === 'lying' && frames) found.push(`${count(frames, 'frame')} came because of the weather in ${Math.round(seconds)} s, though the snow only lay there`);
  if (kind !== 'falling' && pictures) found.push(`${count(pictures, 'picture')} of the snow ${pictures === 1 ? 'was' : 'were'} drawn, though nothing changed`);
  if (kind === 'falling' && each > LIMITS.pictures) found.push(`each heap was drawn ${one(each)} times a second, not at most ${LIMITS.pictures} times`);
  if (asked.fast) found.push(`the weather asked for ${RATES.mains.fast} frames a second ${count(asked.fast, 'time')}`);
  return found;
}

// What it costs: [{ what, over(turn, { before, after }): whether that is too much, kinds, show, why }].
const costOf = (name, of, runs) => [
  { what: name, kinds: ['falling'], runs, of, show: v => `${one(v)} %`, over: (v, { before }) => v - before > Math.max(LIMITS.falling * before, LIMITS.noise(before)), why: 'over a quarter more' },
  { what: name, kinds: ['lying'], of, show: v => `${one(v)} %`, over: (v, { before, after }) => v - before > Math.max(Math.abs(before - (after ?? before)), LIMITS.noise(before)), why: 'more than turns without weather differ from each other' },
];
const COSTS = [
  // (With everybody at rest the snow is what keeps the frames up, so of course that costs more: that is told, not judged.)
  ...costOf("the app's share of a core", t => t.used.cpu, ['awake']),
  ...costOf("the compositor's share of a core", t => t.compositor.cpu ?? null, ['awake']),
  { what: "the app's memory", kinds: ['falling', 'lying'], of: t => t.used.memory, show: mb, over: (v, { before }) => v - before > LIMITS.memory, why: `over ${mb(LIMITS.memory)} more` },
];

// snow.mjs liveSnow()'s result and `system` ('macOS' or 'Windows'). Returns { runs: [{ run, count, turns: turnNumbers() }],
// rate: processes.mjs aboutRates(), findings: [{ run, t, what }], notes, facts, unmeasured }. The last one is what the run
// can't say, through no fault of the app's; a turn it is so of has `unmeasured`, too.
export function judge({ steps, motion, picture, rates, system }) {
  const findings = [], notes = [], runs = [], { facts, unmeasured } = aboutMotion(motion, system);
  for (const step of steps) {
    const { run } = step, turns = turnNumbers(step), find = (t, what) => findings.push({ run, t, what });
    const wrong = wrongIn(step, step.turns.flatMap(t => t.samples), system, { sleeps: run === 'resting' });
    findings.push(...wrong.findings.map(f => ({ run, ...f })));
    notes.push(...wrong.notes.map(n => `${NAMES[run]}: ${n}`));
    const stalls = stallsIn(step, step.turns.flatMap(({ kind, life }) => life.map(p => ({ ...p, doing: { off: 'without weather', ...DOES }[kind] }))));
    notes.push(...stalls.map(s => `${NAMES[run]}, ${aboutStall(s)}`));
    runs.push({ run, count: step.ids.length, turns });
    const good = new Set();
    for (const turn of turns) {
      const other = otherwise(turn, run);
      if (other && nobody(turn, run)) turn.unmeasured = true; else if (other) find(turn.t, other); else { good.add(turn); for (const what of counts(turn)) find(turn.t, what); }
      const { active } = turn.weather.asked;
      if (turn.kind === 'falling' && active) notes.push(`${NAMES[run]}, ${at(turn.t)}: the weather asked for ${RATES.mains.active} frames a second ${count(active, 'time')}: some of it fell off a window.`);
    }
    if (turns.some(t => t.unmeasured)) unmeasured.push(`what falling snow costs ${NAMES[run].toLowerCase()}, in ${count(turns.filter(t => t.unmeasured).length, 'turn')}. For ${system} the last input was over ${without.idle / MINUTE} minutes ago there, and then the app makes no flakes`);
    for (const { what, kinds, runs: only, of, show, over, why } of COSTS) for (const kind of only && !only.includes(run) ? [] : kinds) {
      const both = turns.flatMap((turn, i) => {
        const { before, after } = beside(turns, i);
        if (turn.kind !== kind || !good.has(turn) || !good.has(before) || of(turn) === null || of(before) === null) return [];
        return [{ turn, v: of(turn), before: of(before), after: good.has(after) ? of(after) : null }];
      });
      const more = both.filter(({ v, ...off }) => over(v, off)), says = ({ v, before }) => `${show(before)} without weather and ${show(v)} ${DOES[kind]}`;
      if (more.length && more.length === both.length) find(null, `${what}: ${both.map(says).join(', then ')}: ${why}`);
      else if (more.length) notes.push(`${NAMES[run]}, ${at(more[0].turn.t)}: ${what} was ${says(more[0])}, ${why}, but only this once.`);
    }
    // What a whole snowfall left behind, once everything had been loaded by the one before it.
    const [, first, last] = turns.filter(t => t.kind === 'off' && good.has(t));
    if (last && last.used.memory - first.used.memory > LIMITS.memory) find(null, `the app's memory: ${mb(first.used.memory)} without weather after the first snowfall, ${mb(last.used.memory)} after the second: over ${mb(LIMITS.memory)} stayed behind`);
  }
  notes.push(...aboutCompositor(runs.flatMap(r => r.turns.map(t => t.compositor))));
  facts.push(...aboutTouch(steps.flatMap(s => s.turns), system));
  if (picture) facts.push(`The whole screen in the first turn with falling snow, right before that counts: ${picture}`);
  return { runs, rate: aboutRates(rates), findings, notes, facts, unmeasured };
}

// ---------- the report ----------
export const NAMES = { awake: 'Awake', resting: 'At rest' };
const HEADS = { off: 'No weather', falling: 'It falls', lying: 'It lies' };
const ASKED = [...LEVELS].reverse();
const signed = v => { const says = Math.abs(v).toFixed(2); return `${v < 0 && Number(says) ? '−' : '+'}${says}`; };

const weatherRows = many => [
  { name: 'Frames a second that came because of the weather', of: t => t.weather.frames === null ? null : t.weather.frames / t.weather.seconds, show: one },
  { name: `After how many frames the weather asked for ${ASKED.map(l => RATES.mains[l]).join(' · ')} a second`, of: t => ASKED.map(l => t.weather.asked[l]).join(' · '), show: String },
  { name: 'Flakes in the air', of: t => t.weather.flakes, show: String },
  { name: 'Heaps that lie', of: t => t.weather.heaps, show: String },
  { name: 'Pictures of a heap drawn a second', of: t => t.weather.each, show: v => v.toFixed(2) },
  { name: `Companions asleep, of ${many}`, of: t => t.weather.asleep, show: one },
];

// In Markdown. `about`: lines on what ran, and where; the rest from judge().
export function report({ title, about, runs, rate, findings, notes, facts, unmeasured, broke, system }) {
  const table = ({ run, count: many, turns }) => {
    const cell = ({ of, show, rise }) => (turn, i) => {
      const v = of(turn);
      if (v == null) return '–';
      if (v.why) return unread(v);
      const { before, after } = beside(turns, i), says = off => { const was = off && of(off); return was == null || was.why ? '–' : signed(show === mb ? (v - was) / MB : v - was); };
      return rise && turn.kind !== 'off' ? `${show(v)} (${says(before)}, ${says(after)})` : show(v);
    };
    return [row([`**${NAMES[run]}**`, ...turns.map(t => HEADS[t.kind] + (t.unmeasured ? ', not measured' : ''))]), `|---|${turns.map(() => '--:|').join('')}`, row(['Counted from minute', ...turns.map(t => Math.round(t.t / 60000))]),
      ...[...weatherRows(many), ...rowsOf('life', turns.map(t => ({ life: t })), system)].map(r => row([r.name, ...turns.map(cell(r))])), ''];
  };
  return [`### ${title}: ${broke ? 'not run to the end' : findings.length === 1 ? 'one finding' : findings.length ? `${findings.length} findings` : 'nothing found'}${unmeasured.length && !broke ? `, ${unmeasured.length === 1 ? 'one thing' : `${unmeasured.length} things`} not measured` : ''}`, '',
    ...(broke ? [`**Not run to the end:** ${broke}`, ''] : []),
    ...findings.map(f => `- ❌ ${NAMES[f.run]}${f.t == null ? '' : `, ${at(f.t)}`}: ${f.what}`), ...unmeasured.map(what => `- ⚠️ Not measured: ${what}.`), ...[...notes, ...facts].map(n => `- ${n}`), ...about.map(a => `- ${a}`), ...(rate ? [`- ${rate}`] : []),
    '- In brackets: the difference to the turn without weather before it, and to the one after it. Three numbers: the median, what 95 of 100 stay below, and the worst.',
    '- The load is that of the middle one of three minutes. With everybody at rest it is the snow that keeps the frames up, so what falling costs there is told and not judged.',
    ...(system === 'macOS' ? ["- A page's clock counts in whole milliseconds on macOS, so for the work on a frame go by the averages."] : []), '',
    ...runs.filter(r => r.turns.length).flatMap(table)].join('\n');
}
