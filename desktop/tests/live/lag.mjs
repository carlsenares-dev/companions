// What a run with more and more companions (steps.mjs) says: what the app needs with each number of them, how well it
// keeps its pace, how late it hears of things, and what somebody at the computer would notice of it. Numbers and log
// lines in, answers out: no app and no clock, so all of it has tests (tests/live-many.test.mjs).
//
// Nothing here is too much yet: the numbers are told, and only what is wrong whatever the number is a finding.
import { LEVELS, RATES } from '../../app/pacing.js';
import { PARTS } from '../../app/timing.js';
import { median } from './answering.mjs';
import { at, lasts, loadBetween, mb, memoryOf, one, row, sum, wrongWithTheApp } from './growth.mjs';
import { offScreenSpells, stuckSpells, toPage } from './log.mjs';

// ---------- clocks ----------
// Everything is told in ms since the app started, as its log has them (`t`).

// What the system's clock said, as the test's windows tell it, in the app's time: the log has both with each line.
export function fromSystem(entries) {
  const both = entries.filter(e => e.qpc != null && e.t != null), first = both[0], last = both.at(-1);
  if (!first || last.t === first.t) return () => NaN;
  const perMs = (last.qpc - first.qpc) / (last.t - first.t), offset = median(both.map(e => e.t - (e.qpc - first.qpc) / perMs));
  return clock => (clock - first.qpc) / perMs + offset;
}
// What the page noted of itself since it was last started (app/timing.js), in the app's time: { frames: [{ at, level,
// ms: { part: ms } }], worlds: [[nth, at]], pointer: [[at, x, y]] }. Its lines say what its own clock showed when they
// were sent, and the one that was under way for the shortest time says how far the two clocks are apart (so what comes
// to the page is told that shortest time too late, as when it has gone both ways).
export function fromPage(entries, overlay) {
  const own = entries.slice(entries.findLastIndex(e => e.kind === 'attach' && e.overlay === overlay) + 1).filter(e => e.kind === 'timing' && e.overlay === overlay);
  const apart = own.reduce((least, e) => Math.min(least, e.t - e.now), Infinity);
  return {
    frames: own.flatMap(e => e.at.map((t, i) => ({ at: t + apart, level: LEVELS.find(l => l[0] === e.levels[i]), ms: Object.fromEntries(PARTS.map(part => [part, e.ms[part][i]])) }))),
    worlds: own.flatMap(e => e.worlds.map(([nth, t]) => [nth, t + apart])),
    pointer: own.flatMap(e => e.pointer.map(([t, x, y]) => [t + apart, x, y])),
  };
}

// ---------- the numbers ----------
// { median, high: 95 of 100 are no higher, worst, mean, count }, or null of nothing.
export function spread(list) {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  return { median: median(sorted), high: sorted[Math.ceil(sorted.length * 0.95) - 1], worst: sorted.at(-1), mean: sum(sorted, v => v) / sorted.length, count: sorted.length };
}

// How well the frames kept their pace, for lists of frames in a row, one for each stretch: { reached, wanted }, both a
// second; `late`: how much later than planned a frame came; `work`: how long the page worked for one, and `parts` on what;
// `at`: for each pace the share of the time that frames were planned at it (0 to 1), how many a second came then, and how
// much of a core the page's work took (percent); `spared`: the share of all frames that wouldn't be drawn if the fast
// pace were the active one.
//
// How many are wanted follows from what goes on (pacing.js), so it is counted from one frame to the next. In the time
// between them one was wanted for each interval of the pace the second was planned at. At the two slow paces a frame may
// come early (a blink ends, somebody sets off), so it counts as one wanted; and so does one that is quicker than the one
// before, as nobody knows when in between the pace changed.
export function pace(stretches, rates = RATES.mains) {
  let reached = 0, wanted = 0, ms = 0;
  const at = Object.fromEntries(LEVELS.map(l => [l, { frames: 0, ms: 0, work: 0 }])), workOf = f => sum(PARTS, part => f.ms[part]);
  const late = [], quick = level => LEVELS.indexOf(level);
  for (const frames of stretches) for (let i = 1; i < frames.length; i++) {
    const [before, frame] = [frames[i - 1], frames[i]], gap = frame.at - before.at, planned = 1000 / rates[frame.level];
    const known = quick(frame.level) <= quick(before.level);
    reached++;
    ms += gap;
    wanted += !known ? 1 : quick(frame.level) < quick('active') ? Math.max(1, gap / planned) : gap / planned;
    if (known) late.push(Math.max(0, gap - planned));
    const own = at[frame.level];
    own.frames++; own.ms += gap; own.work += workOf(frame);
  }
  const all = stretches.flat();
  return { reached: ms ? reached / ms * 1000 : 0, wanted: ms ? wanted / ms * 1000 : 0, late: spread(late), work: spread(all.map(workOf)),
    at: Object.fromEntries(LEVELS.map(l => [l, { share: ms ? at[l].ms / ms : 0, reached: at[l].ms ? at[l].frames / at[l].ms * 1000 : null, load: at[l].ms ? 100 * at[l].work / at[l].ms : null }])),
    spared: reached ? Math.max(0, at.fast.frames - at.fast.ms / 1000 * rates.active) / reached : 0,
    parts: Object.fromEntries(PARTS.map(part => [part, all.length ? sum(all, f => f.ms[part]) / all.length : 0])) };
}

// How late what was sent came: for each of `came` ([{ when, is(sent) }]) the last one of `sent` ([{ when, ... }]) before it
// that it may be, each counted once. (Two clocks are compared: up to 2 ms too early is at once.)
function lateness(sent, came) {
  const late = new Map();
  for (const c of came) {
    const s = sent.findLast(s => s.when <= c.when + 2 && c.is(s));
    if (s && !late.has(s)) late.set(s, Math.max(0, c.when - s.when));
  }
  return spread([...late.values()]);
}
const near = (a, b) => Math.abs(a - b) <= 1.5;   // (rounding, in page pixels)

// How late another program's window comes to its turn, and is drawn, of [turn, drawn] every 33 ms (windows.mjs). Later
// than SEEN is what a person sees of something that moves; `often`: so many times a minute.
const SEEN = 50;
function beside(parts) {
  const all = parts.flatMap(p => p.late);
  return { turn: spread(all.map(([turn]) => turn)), drawn: spread(all.map(([, drawn]) => drawn)), often: all.filter(([, drawn]) => drawn > SEEN).length / (sum(parts, p => p.ms) / 60000) };
}

// What the processes have (the middle of the samples) and use (from the first to the last), all and by kind.
function used(samples) {
  const kinds = [...new Set(samples.flatMap(s => s.processes.map(p => p.kind)))];
  const of = only => ({ memory: median(samples.map(s => memoryOf(s.processes, only))), cpu: loadBetween(samples[0], samples.at(-1), only) });
  return { ...of(), kinds: Object.fromEntries(kinds.map(kind => [kind, of(p => p.kind === kind)])) };
}

// The same of the system's compositor: { memory, cpu, exact }, or { why } it can't be told. (macOS says of it only what is
// resident.)
function composed(samples) {
  const own = samples.map(s => s.compositor), missing = own.find(s => s.why);
  if (missing) return { why: missing.why };
  return { memory: median(own.map(({ processes: [c] }) => c.memory ?? c.resident)), cpu: loadBetween(own[0], own.at(-1)), exact: own.every(({ processes: [c] }) => c.exact != null) };
}

const around = (parts, samples) => ({ computer: median(parts.map(p => p.computer)), compositor: composed(samples), beside: beside(parts) });
// Without the app, for comparison: { life, busy }, each { computer, compositor, beside }.
export const zeroNumbers = ({ life, busy, samples }) => ({ life: around(life, samples.life), busy: around(busy, samples.busy) });

// With one number of companions, from its step (steps.mjs): { count, there: ms until everybody was there, life, busy },
// each of the two { used: { memory, cpu, kinds }, computer, compositor, beside, pace }, and busy also { pointer, world }:
// how late a move of the pointer and of a window came to the page. What there isn't, as after a crash, is null.
export function stepNumbers(step, desk) {
  const { entries } = step, screen = entries.find(e => e.kind === 'overlay' && e.primary), overlay = screen?.overlay;
  const of = (kind, more = () => true) => entries.filter(e => e.kind === kind && e.overlay === overlay && more(e));
  const unit = of('page')[0]?.config.unit ?? 1, rates = RATES[of('frames').at(-1)?.mode] ?? RATES.mains;
  const system = fromSystem(entries), page = fromPage(entries, overlay), here = of('everyone')[0];
  const frames = p => page.frames.filter(f => f.at >= system(p.from) && f.at <= system(p.to));
  const part = (parts, samples) => (samples.length > 1 ? { used: used(samples), ...around(parts, samples), pace: pace(parts.map(frames), rates) } : null);
  const found = { count: step.count, there: here ? here.t - system(step.began) : null, life: part(step.life, step.samples.life), busy: part(step.busy, step.samples.busy) };
  if (!found.busy) return found;

  const onPage = (x, y) => toPage({ x, y, width: 0, height: 0 }, { bounds: screen.bounds, unit });
  const to = list => list.map(([clock, x, y]) => { const { l, t } = onPage(x, y); return { when: system(clock), l, t }; });
  const pointer = lateness(to(step.busy.flatMap(p => p.pointer)), page.pointer.map(([when, x, y]) => ({ when, is: s => near(s.l, x) && near(s.t, y) })));
  // (The page counts the worlds it was sent; the log has them in the same order, from the one it began with.)
  const from = entries.findLastIndex(e => e.kind === 'attach' && e.overlay === overlay), worlds = entries.slice(from + 1).filter(e => e.kind === 'world' && e.overlay === overlay);
  const world = lateness(to(step.busy.flatMap(p => p.moves ?? [])), page.worlds.flatMap(([nth, when]) => {
    const seen = worlds[nth - 1]?.world.occluders.find(o => o.id === desk);
    return seen ? [{ when, is: s => near(s.l, seen.l) && near(s.t, seen.t) }] : [];
  }));
  Object.assign(found.busy, { pointer, world });
  return found;
}

// ---------- what is wrong ----------
// steps.mjs liveSteps()'s result and `system` ('macOS' or 'Windows'). Returns { zero, steps, findings, notes }: the numbers,
// what the app did wrong whatever the number of companions, [{ count, t, what }], and what is worth knowing but isn't
// wrong.
export function judge({ desk, zero, steps, system }) {
  const findings = [], notes = [];
  for (const { count, ids, missing, problems, entries, samples } of steps) {
    const find = f => findings.push({ count, ...f }), here = entries.find(e => e.kind === 'everyone') ?? { t: Infinity };
    problems.forEach(find);
    const app = wrongWithTheApp({ samples: [...samples.life, ...samples.busy.slice(1)], entries, system });
    app.findings.forEach(find);
    notes.push(...app.notes.map(n => `With ${count}: ${n}`));
    const spells = stuckSpells(entries, [{ t: here.t, ids: ids.filter(id => !missing.includes(id)) }]);
    for (const s of spells) if (s.what === 'gone') find({ t: s.from, what: `${s.id} is gone for ${lasts(s)}` });
    const stuck = spells.filter(s => s.what !== 'gone').map(s => s.id), beside = offScreenSpells(entries, { rest: 5000, moving: 10000 }).map(s => s.id), names = list => [...new Set(list)].join(', ');
    if (stuck.length) notes.push(`With ${count}: for minutes not drawn, on the same spot or on the way: ${names(stuck)}.`);
    if (beside.length) notes.push(`With ${count}: for more than 5 s partly past the edge of the screen: ${names(beside)}.`);
  }
  const numbers = { zero: zero && zeroNumbers(zero), steps: steps.map(s => stepNumbers(s, desk)) };
  const own = [numbers.zero, ...numbers.steps].flatMap(n => [n?.life?.compositor, n?.busy?.compositor]).filter(Boolean);
  for (const why of new Set(own.map(c => c.why).filter(Boolean))) notes.push(`The system's compositor can't be read here: ${why}.`);
  if (system === 'Windows' && own.some(c => c.exact === false)) notes.push("Windows told its compositor's processor time only in its ticks, so much of it may be missing.");
  return { ...numbers, findings, notes };
}

// ---------- the report ----------
const ms = v => (v < 9.95 ? one(v) : String(Math.round(v))), percent = v => `${one(v)} %`;
const three = s => (s ? [s.median, s.high, s.worst].map(ms).join(' · ') : null);
// Something of each pace, the quickest first. One that never came is a dash.
const PACES = [...LEVELS].reverse();
const each = (p, of) => (p.pace?.work ? PACES.map(l => (p.pace.at[l].share ? of(p.pace.at[l]) : '–')).join(' · ') : null);
const PART = { moving: 'moving everyone', drawing: 'drawing', regions: 'where they can be clicked', acting: 'what they do', pacing: 'how soon the next one' };
const KIND = { app: 'the app itself', page: 'the page', gpu: 'the graphics process', network: 'the network process', browser: "WebView2's own", utility: "WebView2's helpers" };

// The rows of one part (`life` or `busy`): { name, of(numbers of a part), show, rise, base }. With `rise` a cell also has
// what each companion more adds; with `base` the first number of them too, against the computer without the app.
// What `of` gives as { why } can't be read.
const COMPOSITOR = { macOS: 'WindowServer', Windows: 'dwm.exe' };
function rowsOf(which, columns, system) {
  const parts = columns.map(c => c[which]).filter(Boolean), kinds = [...new Set(parts.flatMap(p => Object.keys(p.used?.kinds ?? {})))];
  const name = kind => KIND[kind] ?? kind;
  const composer = (what, number, show) => ({ name: `The system's compositor (${COMPOSITOR[system]}), not in the app's: ${what}`, of: p => (p.compositor.why ? p.compositor : p.compositor[number]), show, rise: true, base: true });
  return [
    ...(which === 'life' ? [
      { name: 'Memory', of: p => p.used?.memory, show: mb, rise: true },
      ...kinds.map(kind => ({ name: `– ${name(kind)}`, of: p => p.used?.kinds[kind]?.memory, show: mb, rise: true })),
    ] : []),
    { name: 'Processor time, % of a core', of: p => p.used?.cpu, show: percent, rise: true },
    ...kinds.map(kind => ({ name: `– ${name(kind)}`, of: p => p.used?.kinds[kind]?.cpu, show: percent, rise: true })),
    ...(which === 'life' ? [composer(`memory${system === 'macOS' ? ' that is resident' : ''}`, 'memory', mb)] : []),
    composer('% of a core', 'cpu', percent),
    { name: 'The whole computer is busy', of: p => p.computer, show: v => `${Math.round(v)} %` },
    { name: 'Frames a second, of those wanted', of: p => (p.pace ? p.pace : null), show: p => `${one(p.reached)} of ${one(p.wanted)}` },
    { name: `Share of the time at ${PACES.map(l => RATES.mains[l]).join(' · ')} frames a second`, of: p => each(p, a => `${Math.round(100 * a.share)} %`), show: String },
    { name: 'Frames a second that came at each', of: p => each(p, a => one(a.reached)), show: String },
    { name: "The page's work at each, % of a core", of: p => each(p, a => one(a.load)), show: String },
    { name: `Frames left out if ${RATES.mains.fast} were ${RATES.mains.active}`, of: p => p.pace?.spared, show: v => `${Math.round(100 * v)} %` },
    { name: 'A frame comes later than planned, ms', of: p => three(p.pace?.late), show: String },
    { name: "The page's work for a frame, ms", of: p => three(p.pace?.work), show: String },
    { name: 'The same on average', of: p => p.pace?.work?.mean, show: v => `${v.toFixed(2)} ms`, rise: true },
    ...Object.entries(PART).map(([part, name]) => ({ name: `– ${name}`, of: p => (p.pace?.work ? p.pace.parts[part] : null), show: v => `${v.toFixed(2)} ms`, rise: true })),
    ...(which === 'busy' ? [
      { name: 'A move of the pointer reaches the page after, ms', of: p => three(p.pointer), show: String },
      { name: 'A window that moved reaches the page after, ms', of: p => three(p.world), show: String },
    ] : []),
    { name: "Another program's window comes to its turn late, ms", of: p => three(p.beside.turn), show: String },
    { name: 'And is drawn after, ms', of: p => three(p.beside.drawn), show: String },
    { name: `Later than ${SEEN} ms, times a minute`, of: p => p.beside.often, show: one },
  ];
}

// In Markdown. `about`: lines on what ran, and where; `all`: how many companions there are; the rest from judge().
export function report({ title, about, all, zero, steps, findings, notes, broke, system }) {
  // (A step that was cut short has fewer numbers, and what is missing is a dash.)
  const columns = [...(zero ? [{ count: 0, ...zero }] : []), ...steps];
  const cells = ({ of, show, rise, base }, which) => columns.map((c, i) => {
    const v = c[which] && of(c[which]);
    if (v == null) return '–';
    if (v.why) return "can't be read here";
    const before = columns[i - 1], was = rise && (before?.count || (base && before)) ? before[which] && of(before[which]) : null;
    if (was == null || was.why) return show(v);
    const each = (v - was) / (c.count - before.count), says = show === mb ? `${(each / 1e6).toFixed(1)} MB` : each.toFixed(2);
    return `${show(v)} (${/^-0\.0+\b/.test(says) ? says.replace('-', '+') : each < 0 ? says.replace('-', '−') : `+${says}`})`;
  });
  const section = (which, name) => (columns.some(c => c[which]) ? [row([`**${name}**`, ...columns.map(() => '')]), ...rowsOf(which, columns, system).map(r => row([r.name, ...cells(r, which)]))] : []);
  return [`### ${title}: ${broke ? 'not run to the end' : findings.length === 1 ? 'one finding' : findings.length ? `${findings.length} findings` : 'nothing found'}`, '',
    ...(broke ? [`**Not run to the end:** ${broke}`, ''] : []),
    ...findings.map(f => `- ❌ With ${f.count}${f.t == null ? '' : `, ${at(f.t)}`}: ${f.what}`), ...notes.map(n => `- ${n}`), ...about.map(a => `- ${a}`),
    "- In brackets: what each companion more adds, from the number before to this one (for the system's compositor, which works without the app too, also to the first). Three numbers: the median, what 95 of 100 stay below, and the worst.",
    ...(system === 'macOS' ? ["- A page's clock counts in whole milliseconds on macOS, so for the work on a frame go by the averages."] : []), '',
    ...(columns.length ? [row(['', ...columns.map(c => (c.count ? `${c.count}${c.count === all ? ' (all)' : ''}` : 'Without the app'))]), `|---|${columns.map(() => '--:|').join('')}`,
      row(['Until all are there', ...columns.map(c => (c.there == null ? '–' : `${one(c.there / 1000)} s`))]),
      ...section('life', 'Nobody at the computer'), ...section('busy', 'The pointer moves, a window is dragged'), ''] : [])].join('\n');
}
