// What the run with snow in turns (snow.mjs) says: what the app and the system's compositor need while snow falls and while
// it lies, beside the turns without weather before and after, and whether the weather did what it should. Numbers and log
// lines in, answers out: no app and no clock, so all of it has tests (tests/live-snow.test.mjs).
//
// Two things are too much whatever the computer: a frame that lying snow asked for (but for a snowball that companions throw
// while they are awake), and a picture of a heap that was drawn for nothing. What it costs is measured, and measurements scatter: so a turn is compared by the middle one of its minutes,
// and only what is so every time, and more than once, is a finding. (A turn is compared with those of the same start of the
// app; how often it is so is counted over all starts with everybody awake, or at rest.)
import { LEVELS, RATES } from '../../app/pacing.js';
import { SNOW_WEATHER } from '../../../engine/weather/snow.js';
import { median } from './answering.mjs';
import { at, loadBetween, mb, memoryOf, one, row, sum } from './growth.mjs';
import { aboutCompositor, aboutStall, readStep, rowsOf, stallsIn, unread, wrongIn } from './lag.mjs';
import { aboutRates } from './processes.mjs';
import { AS, RUNS, TIMES } from './snow.mjs';

const MB = 1e6, MINUTE = 60000, { without } = SNOW_WEATHER;
export const LIMITS = {
  falling: 1 / 4,     // of what the turn without weather before it took, so much more of a core
  memory: 10 * MB,    // more than in that turn
  // More after the last snowfall than after the one before it. The page's place for what it soon throws away doubles once, by up to 32 MB, and that can be at any
  // time, with snow or without. (Whether a little stays of each one, a day with snow says: long.mjs --weather.)
  left: 35 * MB,
  pictures: 4,        // of one heap a second, while it grows
  thrown: 0.06,       // of the frames: awake, a companion's snowball in the air wants the fast pace (some seconds in three minutes)
  // Two measurements of the same thing differ by up to so much of a core (in percent): half a percent on a computer at
  // rest, and a twentieth of all on one that works. Less than that is no difference.
  noise: cpu => Math.max(0.5, cpu / 20),
};

// ---------- the numbers ----------
function minutes(samples, only) {
  const loads = samples.slice(1).map((s, i) => loadBetween(samples[i], s, only));
  return loads.includes(null) ? null : median(loads);
}

const sleeping = e => e.companions.filter(c => c.asleep).length;
// Each turn of one start of the app (snow.mjs): { kind, alone (it falls, and nobody had touched anything for a while), t: when it began to count, ...lag.mjs readStep()'s part, with the
// load of the middle one of its minutes, touch: snow.mjs's, idle: how long ago the last input was at its end, in ms,
// load: snow.mjs's, weather }. `weather` is what the log says of it:
//   looks, other   how often the page said what there is of it, and how often that wasn't this kind of turn
//   flakes, heaps  how many there were, in the middle
//   asked          for how many of the frames it asked for each pace (LEVELS)
//   frames         how many came sooner because of it, or null when the log doesn't say; and in how many `seconds`
//   pictures       how many pictures of heaps were drawn, and of one heap in a second (`each`)
//   asleep         how many companions were, on average
//   big            whether it was a big snowfall (null: the app is from before it said so)
//   minutes        for each of its minutes { cpu, asleep, flakes }
// Only processes that are there in every turn count: the page of a closed settings window is kept by macOS for a while.
export function turnNumbers(step) {
  const log = readStep(step), all = step.turns.flatMap(t => t.samples).map(s => new Set(s.processes.map(p => p.key)));
  const steady = p => all.every(keys => keys.has(p.key));
  return step.turns.filter(t => t.samples.length > 1).map(({ kind, alone = false, touch, life, samples, load }) => {
    const from = log.system(life[0].from), to = log.system(life.at(-1).to), during = e => e.t >= from && e.t <= to;
    const looks = log.of('timing', during), counted = log.of('frames', e => during(e) && e.t - e.ms >= from), where = log.of('where', during);
    const asked = looks.map(e => e.weather).join(''), ofEach = count => (looks.length ? median(looks.map(e => count(e.snow))) : 0);
    // (They are counted from when the page made its weather, so again from 0 when it made another.)
    const made = looks.map(e => e.snow?.strips ?? 0), drawn = sum(made.slice(1).map((n, i) => Math.max(0, n - made[i])), n => n);
    const heaps = ofEach(snow => snow?.heaps ?? 0), seconds = looks.length ? (looks.at(-1).t - looks[0].t) / 1000 : 0;
    // (How long ago the last input was at the turn's end, for the system: nobody is there after the test's touch.)
    // What each minute was like: the load goes with how many are up, and with how much is in the air.
    const minuteOf = (part, i) => {
      const within = e => e.t >= log.system(part.from) && e.t <= log.system(part.to), its = where.filter(within), seen = looks.filter(within);
      return { cpu: loadBetween(samples[i], samples[i + 1], steady), asleep: its.length ? sum(its, sleeping) / its.length : null, flakes: seen.length ? median(seen.map(e => e.snow?.flakes ?? 0)) : null };
    };
    return { kind, alone, t: from, touch, load, idle: touch.idle[1] + samples.at(-1).t - touch.t, ...log.part(life, samples.map(s => ({ ...s, processes: s.processes.filter(steady) })), minutes),
      weather: {
        looks: looks.length, other: looks.filter(e => !AS[kind](e.snow)).length, flakes: ofEach(snow => snow?.flakes ?? 0), heaps,
        asked: Object.fromEntries(LEVELS.map(l => [l, asked.split(l[0]).length - 1])),
        frames: counted.length ? sum(counted, e => e.why.weather ?? 0) : null, seconds: sum(counted, e => e.ms) / 1000,
        pictures: drawn, each: heaps && seconds ? drawn / heaps / seconds : 0,
        asleep: where.length ? sum(where, sleeping) / where.length : null,
        big: looks.findLast(e => e.snow)?.snow.big ?? null, minutes: life.map(minuteOf),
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
  const few = 'the page is told that less motion is wanted and makes only a few of the flakes';
  if (motion.found) return { facts: [`${system} shows animations here, so the page makes all the flakes.`], unmeasured: [] };
  if (motion.on) return { facts: [`${system} showed no animations here, and then ${few}. They were switched on before the app started, so it made all of them, and off again at the end.`], unmeasured: [] };
  return { facts: [], unmeasured: [`what all the flakes cost. ${system} shows no animations here, so ${few}, and they weren't switched on: ${motion.why}`] };
}
function aboutTouch(turns, system) {
  if (!turns.length) return [];
  const longest = i => Math.max(...turns.map(t => t.touch.idle[i])), why = turns.find(t => t.touch.why)?.touch.why;
  return [`The test touched the mouse before each turn. For ${system} the last input was up to ${ago(longest(0))} ago right before that, and up to ${ago(longest(1))} right after it${longest(1) < 1000 ? ': the touch counts' : `: the touch does not count${why ? ` (${why})` : ''}`}.`];
}
// How often it gave way to somebody else, and what there was no time for.
function aboutWaits(waits) {
  if (!waits) return [];
  if (!waits.length) return ['Nobody else needed the computer meanwhile, so it never had to give way.'];
  const each = waits.map(({ t, ms }) => `${at(t)} for ${ago(ms)}`).join(', ');
  return [`It gave way to somebody else who needed the computer ${waits.length === 1 ? 'once' : `${waits.length} times`}, for ${ago(sum(waits, w => w.ms))} in all (${each}). Each time the app was quit and the series of turns began anew; the turns it had played count.`];
}
const aboutLeft = (left, steps) => (left?.length ? [`${left.length} of the ${left.length + steps.filter(s => !s.cut).length} series to the end (${left.map(run => NAMES[run].toLowerCase()).join(', ')}). After ${TIMES.most / 60 / MINUTE} hours it ends with what it has`] : []);
// What it did that it must not do, however fast the computer is: a list of texts. (Lying snow that has settled is drawn again only for
// who walks, lands or digs in it: at rest nobody does.)
function counts({ kind, weather: { asked, frames, pictures, each, seconds } }, run) {
  const found = [];
  if (frames === null) found.push('the log does not say why frames came');
  // Awake, companions throw snowballs, and only one in the air wants the fast pace: what comes beside that is the lying snow's.
  const thrown = run === 'awake' && asked.fast <= LIMITS.thrown * sum(Object.values(asked), n => n) ? asked.fast : 0;
  if (kind === 'lying' && frames > thrown) found.push(`${count(frames, 'frame')} came because of the weather in ${Math.round(seconds)} s, though the snow only lay there`);
  if (pictures && (kind === 'off' || kind === 'lying' && run === 'resting')) found.push(`${count(pictures, 'picture')} of the snow ${pictures === 1 ? 'was' : 'were'} drawn, though nothing changed`);
  if (kind === 'falling' && each > LIMITS.pictures) found.push(`each heap was drawn ${one(each)} times a second, not at most ${LIMITS.pictures} times`);
  if (asked.fast > thrown) found.push(`the weather asked for ${RATES.mains.fast} frames a second ${count(asked.fast, 'time')}`);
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

// snow.mjs liveSnow()'s result and `system` ('macOS' or 'Windows'). Returns { runs, rate, findings, notes, facts, unmeasured }:
//   runs         one for each start of the app: { run, start, cut, count, turns: turnNumbers() }
//   rate         processes.mjs aboutRates()
//   findings     [{ run, start, t, what }]; one from all starts of a run has no `start`
//   unmeasured   what it can't say, through no fault of the app's; a turn it is so of has it, too
export function judge({ steps, waits, left, motion, picture, rates, system }) {
  const findings = [], notes = [], runs = [], good = new Set(), called = callsOf(steps), { facts, unmeasured } = aboutMotion(motion, system);
  for (const step of steps) {
    const { run, start, cut } = step, turns = turnNumbers(step), find = (t, what) => findings.push({ run, start, t, what });
    const wrong = wrongIn(step, step.turns.flatMap(t => t.samples), system, { sleeps: run === 'resting' });
    findings.push(...wrong.findings.map(f => ({ run, start, ...f })));
    notes.push(...wrong.notes.map(n => `${called(step)}: ${n}`));
    const stalls = stallsIn(step, step.turns.flatMap(({ kind, life }) => life.map(p => ({ ...p, doing: { off: 'without weather', ...DOES }[kind] }))));
    notes.push(...stalls.map(s => `${called(step)}, ${aboutStall(s)}`));
    runs.push({ run, start, cut, count: step.ids.length, turns });
    for (const turn of turns) {
      const other = otherwise(turn, run);
      if (other && nobody(turn, run)) turn.unmeasured = true; else if (other) find(turn.t, other); else { good.add(turn); for (const what of counts(turn, run)) find(turn.t, what); }
      const { active, fast } = turn.weather.asked;
      if (run === 'awake' && fast) notes.push(`${called(step)}, ${at(turn.t)}: the weather asked for ${RATES.mains.fast} frames a second ${count(fast, 'time')}: a companion's snowball was in the air.`);
      if (turn.kind === 'falling' && active) notes.push(`${called(step)}, ${at(turn.t)}: the weather asked for ${RATES.mains.active} frames a second ${count(active, 'time')}: some of it fell off a window.`);
    }
    // What the last whole snowfall left behind, once everything had been loaded by those before it.
    const [first, last] = turns.filter(t => t.kind === 'off' && good.has(t)).filter(t => t !== turns[0]).slice(-2);
    const after = turn => ['first', 'second', 'third'][turns.slice(0, turns.indexOf(turn)).filter(t => t.kind === 'falling').length - 1] ?? 'last';
    if (last && last.used.memory - first.used.memory > LIMITS.left) find(null, `the app's memory: ${mb(first.used.memory)} without weather after the ${after(first)} snowfall, ${mb(last.used.memory)} after the ${after(last)}: over ${mb(LIMITS.left)} stayed behind`);
  }
  for (const run of new Set(steps.map(s => s.run))) {
    const mine = runs.filter(r => r.run === run), empty = mine.flatMap(r => r.turns).filter(t => t.unmeasured).length;
    if (empty) unmeasured.push(`what falling snow costs ${NAMES[run].toLowerCase()}, in ${count(empty, 'turn')}. For ${system} the last input was over ${without.idle / MINUTE} minutes ago there, and then the app makes no flakes`);
    for (const { what, kinds, runs: only, of, show, over, why } of COSTS) for (const kind of only && !only.includes(run) ? [] : kinds) {
      const all = mine.flatMap(({ start, turns }) => turns.flatMap((turn, i) => {
        const { before, after } = beside(turns, i);
        if (turn.kind !== kind || !good.has(turn) || !good.has(before) || of(turn) === null || of(before) === null) return [];
        return [{ run, start, turn, v: of(turn), before: of(before), after: good.has(after) ? of(after) : null }];
      }));
      const more = all.filter(({ v, before, after }) => over(v, { before, after })), says = ({ v, before }) => `${show(before)} without weather and ${show(v)} ${DOES[kind]}`;
      if (more.length > 1 && more.length === all.length) findings.push({ run, t: null, what: `${what}: ${all.map(says).join(', then ')}: ${why}` });
      else if (more.length) notes.push(`${called(more[0])}, ${at(more[0].turn.t)}: ${what} was ${says(more[0])}, ${why}, but ${all.length === 1 ? 'it was measured only this once' : more.length === 1 ? 'only this once' : `only ${more.length} of ${all.length} times`}.`);
    }
  }
  unmeasured.push(...aboutLeft(left, steps));
  notes.push(...aboutCompositor(runs.flatMap(r => r.turns.map(t => t.compositor))));
  facts.push(...aboutWaits(waits), ...aboutTouch(steps.flatMap(s => s.turns), system));
  if (picture) facts.push(`The whole screen in the first turn with falling snow, right before that counts: ${picture}`);
  return { runs, rate: aboutRates(rates), findings, notes, facts, unmeasured };
}

// ---------- the report ----------
export const NAMES = { awake: 'Awake', resting: 'At rest' };
// What one start of the app is called in the report: with its number where there was more than one like it.
const callsOf = starts => ({ run, start }) => `${NAMES[run]}${start && starts.filter(s => s.run === run).length > 1 ? `, start ${start}` : ''}`;
const HEADS = { off: 'No weather', falling: 'It falls', lying: 'It lies' };
const ASKED = [...LEVELS].reverse();
const signed = v => { const says = Math.abs(v).toFixed(2); return `${v < 0 && Number(says) ? '−' : '+'}${says}`; };

const LOAD = { name: "The computer's load (the average of a minute), when it begins to count and at the end", of: t => t.load, show: list => list.map(one).join(' → ') };
const weatherRows = many => [
  { name: 'Frames a second that came because of the weather', of: t => t.weather.frames === null ? null : t.weather.frames / t.weather.seconds, show: one },
  { name: `After how many frames the weather asked for ${ASKED.map(l => RATES.mains[l]).join(' · ')} a second`, of: t => ASKED.map(l => t.weather.asked[l]).join(' · '), show: String },
  { name: 'Flakes in the air', of: t => t.weather.flakes, show: String },
  { name: 'Heaps that lie', of: t => t.weather.heaps, show: String },
  { name: 'Pictures of a heap drawn a second', of: t => t.weather.each, show: v => v.toFixed(2) },
  { name: `Companions asleep, of ${many}`, of: t => t.weather.asleep, show: one },
  { name: 'A big snowfall (one in six is)', of: t => t.kind === 'falling' ? t.weather.big : null, show: big => (big ? 'yes' : 'no') },
  { name: 'Each minute: % of a core · asleep · flakes', of: t => t.weather.minutes, show: list => list.map(m => [m.cpu, m.asleep, m.flakes].map(v => (v === null ? '–' : one(v))).join(' · ')).join('<br>') },
];

// In Markdown. `about`: lines on what ran, and where; the rest from judge().
export function report({ title, about, runs, rate, findings, notes, facts, unmeasured, broke, system }) {
  const called = callsOf(runs), table = ({ run, start, count: many, turns }) => {
    const cell = ({ of, show, rise }) => (turn, i) => {
      const v = of(turn);
      if (v == null) return '–';
      if (v.why) return unread(v);
      const { before, after } = beside(turns, i), says = off => { const was = off && of(off); return was == null || was.why ? '–' : signed(show === mb ? (v - was) / MB : v - was); };
      return rise && turn.kind !== 'off' ? `${show(v)} (${says(before)}, ${says(after)})` : show(v);
    };
    return [row([`**${called({ run, start })}**`, ...turns.map(t => HEADS[t.kind] + (t.alone ? ', nobody there' : '') + (t.unmeasured ? ', not measured' : ''))]), `|---|${turns.map(() => '--:|').join('')}`, row(['Counted from minute', ...turns.map(t => Math.round(t.t / 60000))]),
      ...[...(turns.some(t => t.load) ? [LOAD] : []), ...weatherRows(many), ...rowsOf('life', turns.map(t => ({ life: t })), system)].map(r => row([r.name, ...turns.map(cell(r))])), ''];
  };
  return [`### ${title}: ${broke ? 'not run to the end' : findings.length === 1 ? 'one finding' : findings.length ? `${findings.length} findings` : 'nothing found'}${unmeasured.length && !broke ? `, ${unmeasured.length === 1 ? 'one thing' : `${unmeasured.length} things`} not measured` : ''}`, '',
    ...(broke ? [`**Not run to the end:** ${broke}`, ''] : []),
    ...findings.map(f => `- ❌ ${called(f)}${f.t == null ? '' : `, ${at(f.t)}`}: ${f.what}`), ...unmeasured.map(what => `- ⚠️ Not measured: ${what}.`), ...[...notes, ...facts].map(n => `- ${n}`), ...about.map(a => `- ${a}`), ...(rate ? [`- ${rate}`] : []),
    '- In brackets: the difference to the turn without weather before it, and to the one after it. Three numbers: the median, what 95 of 100 stay below, and the worst.',
    '- The load is that of the middle one of three minutes. With everybody at rest it is the snow that keeps the frames up, so what falling costs there is told and not judged.',
    ...(system === 'macOS' ? ["- A page's clock counts in whole milliseconds on macOS, so for the work on a frame go by the averages."] : []), '',
    // (Turns without weather alone, before it had to give way, have nothing beside them.)
    ...runs.filter(r => r.turns.some(t => !r.cut || t.kind !== 'off')).flatMap(table)].join('\n');
}
