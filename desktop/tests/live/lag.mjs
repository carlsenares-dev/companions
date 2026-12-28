// What a run with more and more companions (steps.mjs) says: what the app needs with each number of them, how well it
// keeps its pace, how late it hears of things, and what somebody at the computer would notice of it. Numbers and log
// lines in, answers out: no app and no clock, so all of it has tests (tests/live-many.test.mjs).
//
// Nothing here is too much yet: the numbers are told, and only what is wrong whatever the number is a finding.
import { LEVELS, rateOf, RATES } from '../../app/pacing.js';
import { PARTS } from '../../app/timing.js';
import { median } from './answering.mjs';
import { at, lasts, loadBetween, mb, memoryOf, one, row, sum, wrongWithTheApp } from './growth.mjs';
import { offScreenSpells, stuckSpells, toPage } from './log.mjs';
import { aboutRates } from './processes.mjs';

const MODES = Object.keys(RATES);
// What the parts of a frame's work are called in a report.
const PART = { moving: 'moving everyone', drawing: 'drawing', areas: 'where they can be clicked', regions: 'telling the app that', acting: 'what they do', pacing: 'how soon the next one' };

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
// mode, ms: { part: ms } }], worlds: [[nth, at]], pointer: [[at, x, y]], timers: [at] }, the last ones when its own timer
// sent these lines. They say what its own clock showed then, and the one that was under way for the shortest time says
// how far the two clocks are apart (so what comes to the page is told that shortest time too late, as when it has gone
// both ways). The app may be from an earlier commit: a part or a mode its page didn't note is null.
export function fromPage(entries, overlay) {
  const own = entries.slice(entries.findLastIndex(e => e.kind === 'attach' && e.overlay === overlay) + 1).filter(e => e.kind === 'timing' && e.overlay === overlay);
  const apart = own.reduce((least, e) => Math.min(least, e.t - e.now), Infinity);
  return {
    frames: own.flatMap(e => e.at.map((t, i) => ({ at: t + apart, level: LEVELS.find(l => l[0] === e.levels[i]), mode: MODES.find(m => m[0] === e.modes?.[i]) ?? null, ms: Object.fromEntries(PARTS.map(part => [part, e.ms[part]?.[i] ?? null])) }))),
    worlds: own.flatMap(e => e.worlds.map(([nth, t]) => [nth, t + apart])),
    pointer: own.flatMap(e => e.pointer.map(([t, x, y]) => [t + apart, x, y])),
    timers: own.map(e => e.now + apart),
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
// much of that time the page worked (percent); `modes`: the share of the frames in each power mode; `spared`: the share of
// all frames that wouldn't be drawn if the fast pace were the active one. (`parts` and `modes` have null for what the page
// doesn't note.)
//
// How many are wanted follows from what goes on, the power mode and a `cap` that is set (pacing.js), so it is counted from
// one frame to the next. In the time between them one was wanted for each interval of the pace the second was planned at.
// At the two slow paces a frame may come early (a blink ends, somebody sets off), so it counts as one wanted; and so does
// one that is quicker than the one before, as nobody knows when in between the pace changed.
export function pace(stretches, cap = Infinity) {
  let reached = 0, wanted = 0, ms = 0, slower = 0;
  const at = Object.fromEntries(LEVELS.map(l => [l, { frames: 0, ms: 0, work: 0 }])), workOf = f => sum(PARTS, part => f.ms[part]);
  const late = [], quick = level => LEVELS.indexOf(level);
  for (const frames of stretches) for (let i = 1; i < frames.length; i++) {
    const [before, frame] = [frames[i - 1], frames[i]], gap = frame.at - before.at, planned = 1000 / rateOf(frame.mode, frame.level, cap);
    const known = quick(frame.level) <= quick(before.level);
    reached++;
    ms += gap;
    wanted += !known ? 1 : quick(frame.level) < quick('active') ? Math.max(1, gap / planned) : gap / planned;
    if (known) late.push(Math.max(0, gap - planned));
    const own = at[frame.level];
    own.frames++; own.ms += gap; own.work += workOf(frame);
    if (frame.level === 'fast') slower += gap / 1000 * rateOf(frame.mode, 'active', cap);
  }
  const all = stretches.flat();
  return { reached: ms ? reached / ms * 1000 : 0, wanted: ms ? wanted / ms * 1000 : 0, late: spread(late), work: spread(all.map(workOf)),
    at: Object.fromEntries(LEVELS.map(l => [l, { share: ms ? at[l].ms / ms : 0, reached: at[l].ms ? at[l].frames / at[l].ms * 1000 : null, load: at[l].ms ? 100 * at[l].work / at[l].ms : null }])),
    modes: all.some(f => !f.mode) ? null : Object.fromEntries(MODES.map(m => [m, all.length ? all.filter(f => f.mode === m).length / all.length : 0])),
    spared: reached ? Math.max(0, at.fast.frames - slower) / reached : 0,
    parts: Object.fromEntries(PARTS.map(part => [part, all.some(f => f.ms[part] === null) ? null : all.length ? sum(all, f => f.ms[part]) / all.length : 0])) };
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

// What a list of samples says of the load, from the first to the last, or null when that isn't known.
const overall = (samples, only) => loadBetween(samples[0], samples.at(-1), only);

// What the processes have (the middle of the samples) and use, all and by kind.
function used(samples, load) {
  const kinds = [...new Set(samples.flatMap(s => s.processes.map(p => p.kind)))];
  const of = only => ({ memory: median(samples.map(s => memoryOf(s.processes, only))), cpu: load(samples, only) });
  return { ...of(), kinds: Object.fromEntries(kinds.map(kind => [kind, of(p => p.kind === kind)])) };
}

// The same of the system's compositor: { memory, cpu }, or { why } it can't be told. (macOS says of it only what is
// resident.)
function composed(samples, load) {
  const own = samples.map(s => s.compositor), missing = own.find(s => s.why);
  if (missing) return { why: missing.why };
  return { memory: median(own.map(({ processes: [c] }) => c.memory ?? c.resident)), cpu: load(own), counted: own.every(({ processes: [c] }) => c.cycles !== null) };
}

const around = (parts, samples, load = overall) => ({ computer: median(parts.map(p => p.computer)), compositor: composed(samples, load), beside: beside(parts) });
// Without the app, for comparison: { life, busy }, each { computer, compositor, beside }.
export const zeroNumbers = ({ life, busy, samples }) => ({ life: around(life, samples.life), busy: around(busy, samples.busy) });

// The log of one start of the app (steps.mjs live()), as its main screen's page wrote it: { screen: that overlay's line,
// overlay, unit, cap: the limit of frames a second that is set, system: fromSystem(), page: fromPage(), of(kind, more): its
// lines of a kind, part }. part(parts, samples, load) turns what was noted into { used: { memory, cpu, kinds }, computer, compositor, beside, pace }, or null of fewer
// than two samples; load(samples, only) says how much of a core was used in them.
export function readStep({ entries }) {
  const screen = entries.find(e => e.kind === 'overlay' && e.primary), overlay = screen?.overlay;
  const of = (kind, more = () => true) => entries.filter(e => e.kind === kind && e.overlay === overlay && more(e));
  const { unit = 1, debug } = of('page')[0]?.config ?? {}, cap = debug?.fps || Infinity;
  const system = fromSystem(entries), page = fromPage(entries, overlay);
  const frames = p => page.frames.filter(f => f.at >= system(p.from) && f.at <= system(p.to));
  const part = (parts, samples, load = overall) => (samples.length > 1 ? { used: used(samples, load), ...around(parts, samples, load), pace: pace(parts.map(frames), cap) } : null);
  return { screen, overlay, unit, cap, system, page, of, part };
}

// With one number of companions, from its step (steps.mjs): { count, ids, there: ms until everybody was there, life, busy, stalls },
// each of the two as readStep()'s part() has it, and busy also { pointer, world }:
// how late a move of the pointer and of a window came to the page. What there isn't, as after a crash, is null.
const BUSY = ['while the pointer moved', 'while a window was dragged'];
export function stepNumbers(step, desk) {
  const { entries } = step, { screen, overlay, unit, system, page, of, part } = readStep(step), here = of('everyone')[0];
  const found = { count: step.count, ids: step.ids, there: here ? here.t - system(step.began) : null, stalls: stallsIn(step, [...step.life.map(p => ({ ...p, doing: 'while nobody did anything' })), ...step.busy.map((p, i) => ({ ...p, doing: BUSY[i] }))]), life: part(step.life, step.samples.life), busy: part(step.busy, step.samples.busy) };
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

// ---------- stalls ----------
// No frame for longer than STALL ms, where one was wanted sooner, is a stall that somebody sees. Each gets a line that says
// what else went on meanwhile, as that says where to look: whether the page's own code ran, and whether the computer
// was late for another program too. A pause, a screen with nobody on it and the wait of a slow pace are none.
const STALL = 500, HELD = 250, TURN = 33, TIMER = 2000;   // ms; TURN: windows.mjs watch(), TIMER: the page's own for its lines
// The turns of the test's window in one part, [{ at: when it was due, drawn: how many ms later it was drawn }].
function turnsOf({ from, late }, system) {
  let due = system(from);
  return late.map(([turn, drawn]) => { const at = due += TURN; due += TURN * Math.floor(turn / TURN); return { at, drawn }; });
}
// Those in one start of the app (steps.mjs live()), from when everybody was there. `parts`: what was noted while something
// went on, each with `doing`, that in words. Each is { t, ms, doing, worked: how many of them the page worked on the frame
// before, and `on` what most; stood: for how long at the most none of its code ran though something was `due`, [moves of
// the pointer, timers]; ran: what did run, { moves, worlds, timers }; beside: by how much the test's window was drawn late
// then, or null when nobody looked }.
export function stallsIn(step, parts) {
  const { page, of, system, cap } = readStep(step), here = of('everyone')[0], where = of('where');
  if (!here) return [];
  const rests = (from, to) => [where.findLast(e => e.t <= from), ...where.filter(e => e.t > from && e.t < to)].some(e => e && (e.paused || !e.companions.length));
  const sent = parts.flatMap(p => (p.pointer ?? []).map(([clock]) => system(clock)));
  return page.frames.slice(1).flatMap((frame, i) => {
    const before = page.frames[i], ms = frame.at - before.at;
    if (before.at < here.t || ms <= STALL || ms <= 1.5 * 1000 / rateOf(frame.mode, frame.level, cap) || rests(before.at, frame.at)) return [];
    const worked = sum(PARTS, part => before.ms[part]), on = PARTS.reduce((most, part) => (before.ms[part] > before.ms[most] ? part : most));
    const start = before.at + worked, within = t => t > start && t < frame.at, came = list => list.filter(within);
    const ran = { moves: came(page.pointer.map(([t]) => t)), worlds: came(page.worlds.map(([, t]) => t)), timers: came(page.timers) };
    // The longest time without a sign of its code, and what should have been one.
    const signs = [start, ...Object.values(ran).flat().sort((a, b) => a - b), frame.at];
    const nth = signs.slice(1).reduce((most, t, k) => (t - signs[k] > signs[most + 1] - signs[most] ? k : most), 0), [a, b] = [signs[nth], signs[nth + 1]], last = page.timers.findLast(t => t <= a);
    const due = [sent.filter(t => t > a && t < b - 50).length, last === undefined ? 0 : Math.max(0, Math.floor((b - 50 - last) / TIMER))];
    const part = parts.find(p => system(p.to) > before.at && system(p.from) < frame.at), turns = part ? turnsOf(part, system).filter(t => t.at + t.drawn > before.at && t.at < frame.at) : [];
    return [{ t: before.at, ms, doing: part?.doing ?? null, worked, on, stood: due.some(Boolean) && b - a > HELD ? b - a : 0, due,
      ran: Object.fromEntries(Object.entries(ran).map(([what, times]) => [what, times.length])), beside: turns.length ? Math.max(...turns.map(t => t.drawn)) : null }];
  });
}
const many = (n, what) => (n ? [`${n} ${n === 1 ? what[0] : what[1]}`] : []), MOVES = ['move of the pointer', 'moves of the pointer'], secs = ms => `${one(ms / 1000)} s`;
export function aboutStall({ t, ms, doing, worked, on, stood, due, ran, beside }) {
  const came = [...many(ran.moves, MOVES), ...many(ran.worlds, ['change of a window', 'changes of windows']), ...many(ran.timers, ['timer', 'timers'])].join(', ');
  const why = worked > ms / 2 ? `the page worked ${secs(worked)} on the frame before, most of it on "${PART[on]}"`
    : stood ? `for ${secs(stood)} of it none of the page's code ran, with ${[...many(due[0], MOVES), ...many(due[1], ['timer', 'timers'])].join(' and ')} due${came && ms - stood > HELD ? `; in the rest it ran (${came}) and only no frame came` : ''}`
      : came ? `the page's code ran meanwhile (${came}), only no frame came` : "nothing of the page's code was due meanwhile, so whether it could run isn't known";
  const window = beside === null ? '' : beside > SEEN ? `. Another program's window was late too, by up to ${Math.round(beside)} ms` : `. Another program's window was on time (at most ${Math.round(beside)} ms late)`;
  return `⚠️ after ${Math.round(t / 1000)} s no frame came for ${secs(ms)}${doing ? ` ${doing}` : ''}: ${why}${window}.`;
}

// ---------- what is wrong ----------
// Whether fewer than one in ten of at least five were ever at another place than at first. (One alone may well rest that long.)
const FEW = 5, ELSEWHERE = 2;
function nobodyMoves(entries, ids) {
  const first = new Map(), went = new Set();
  let looks = 0;
  for (const e of entries) {
    if (e.kind !== 'where') continue;
    looks++;
    for (const { id, x, y } of e.companions) {
      const at = first.get(id);
      if (!at) first.set(id, { x, y }); else if (Math.hypot(x - at.x, y - at.y) > ELSEWHERE) went.add(id);
    }
  }
  return looks > 2 && ids.length >= FEW && first.size >= FEW && went.size < first.size / 10;
}
// What the app did wrong in one start of it (steps.mjs live()), with `samples` in the order of time: { findings: [{ t, what }],
// notes }. `sleeps`: they may stay on the same spot as long as they like.
export function wrongIn({ ids, missing, problems, entries }, samples, system, { sleeps = false } = {}) {
  const here = entries.find(e => e.kind === 'everyone') ?? { t: Infinity }, app = wrongWithTheApp({ samples, entries, system });
  const findings = [...problems, ...app.findings], notes = [...app.notes];
  const spells = stuckSpells(entries, [{ t: here.t, ids: ids.filter(id => !missing.includes(id)) }]);
  for (const s of spells) if (s.what === 'gone') findings.push({ t: s.from, what: `${s.id} is gone for ${lasts(s)}` });
  const stuck = spells.filter(s => s.what !== 'gone' && !(sleeps && s.what === 'still')).map(s => s.id), beside = offScreenSpells(entries, { rest: 5000, moving: 10000 }).map(s => s.id), names = list => [...new Set(list)].join(', ');
  if (!sleeps && nobodyMoves(entries, ids)) findings.push({ t: null, what: 'nearly everyone stood on the same spot all the time, so its numbers are of companions at rest (does the computer ask for less motion?)' });
  if (stuck.length) notes.push(`for minutes not drawn, on the same spot or on the way: ${names(stuck)}.`);
  if (beside.length) notes.push(`for more than 5 s partly past the edge of the screen: ${names(beside)}.`);
  return { findings, notes };
}
// Whether the app is from before its page timed by itself how long the click areas take.
export const untimed = ({ life }) => life?.pace?.parts.areas === null, UNTIMED = `The page of this version doesn't time by itself "${PART.areas}": that is in "${PART.drawing}"`;
// What there is to say of how the system's compositor could be read, from all numbers of it.
export function aboutCompositor(own) {
  const notes = [...new Set(own.map(c => c.why).filter(Boolean))].map(why => `The system's compositor can't be read here: ${why}.`);
  if (own.some(c => c.counted === false)) notes.push("Windows did not say how many cycles its compositor used, so its share of a core is not known.");
  return notes;
}

// steps.mjs liveSteps()'s result and `system` ('macOS' or 'Windows'). Returns { zero, steps, rate, findings, notes }: the
// numbers, processes.mjs aboutRates(), what the app did wrong whatever the number of companions, [{ count, t, what }], and
// what is worth knowing but isn't wrong.
export function judge({ desk, zero, steps, resting = false, rates, system }) {
  const findings = [], notes = [];
  for (const step of steps) {
    const { count, samples } = step, wrong = wrongIn(step, [...samples.life, ...samples.busy.slice(1)], system, { sleeps: resting });
    findings.push(...wrong.findings.map(f => ({ count, ...f })));
    notes.push(...wrong.notes.map(n => `With ${count}: ${n}`));
  }
  const numbers = { zero: zero && zeroNumbers(zero), steps: steps.map(s => stepNumbers(s, desk)) };
  for (const { count, stalls } of numbers.steps) notes.push(...stalls.map(s => `With ${count}, ${aboutStall(s)}`));
  if (numbers.steps.some(s => s.life && untimed(s))) notes.push(`${UNTIMED}.`);
  notes.push(...aboutCompositor([numbers.zero, ...numbers.steps].flatMap(n => [n?.life?.compositor, n?.busy?.compositor]).filter(Boolean)));
  return { ...numbers, rate: aboutRates(rates), findings, notes };
}

// ---------- the report ----------
const ms = v => (v < 9.95 ? one(v) : String(Math.round(v))), percent = v => `${one(v)} %`;
const three = s => (s ? [s.median, s.high, s.worst].map(ms).join(' · ') : null);
// Something of each pace, the quickest first. One that never came is a dash.
const PACES = [...LEVELS].reverse();
const each = (p, of) => (p.pace?.work ? PACES.map(l => (p.pace.at[l].share ? of(p.pace.at[l]) : '–')).join(' · ') : null);
const KIND = { app: 'the app itself', page: 'the page', gpu: 'the graphics process', network: 'the network process', browser: "WebView2's own", utility: "WebView2's helpers" };

// The rows of one part (`life` or `busy`): { name, of(numbers of a part), show, rise, base }. With `rise` a cell also has
// the difference to the number before, for each companion more; with `base` the first number of them too, against the
// computer without the app.
// What `of` gives as { why } can't be read, and a load that is null isn't known.
const COMPOSITOR = { macOS: 'WindowServer', Windows: 'dwm.exe' }, loadOf = of => (of?.cpu === null ? { why: 'not known' } : of?.cpu);
// What a cell says of something with a `why`.
export const unread = v => (v.why === 'not known' ? v.why : "can't be read here");
export function rowsOf(which, columns, system) {
  const parts = columns.map(c => c[which]).filter(Boolean), kinds = [...new Set(parts.flatMap(p => Object.keys(p.used?.kinds ?? {})))];
  const name = kind => KIND[kind] ?? kind;
  const composer = (what, number, show) => ({ name: `The system's compositor (${COMPOSITOR[system]}), not in the app's: ${what}`, of: p => (p.compositor.why ? p.compositor : number === 'cpu' ? loadOf(p.compositor) : p.compositor[number]), show, rise: true, base: true });
  return [
    ...(which === 'life' ? [
      { name: 'Memory', of: p => p.used?.memory, show: mb, rise: true },
      ...kinds.map(kind => ({ name: `– ${name(kind)}`, of: p => p.used?.kinds[kind]?.memory, show: mb, rise: true })),
    ] : []),
    { name: 'Processor time, % of a core', of: p => loadOf(p.used), show: percent, rise: true },
    ...kinds.map(kind => ({ name: `– ${name(kind)}`, of: p => loadOf(p.used?.kinds[kind]), show: percent, rise: true })),
    ...(which === 'life' ? [composer(`memory${system === 'macOS' ? ' that is resident' : ''}`, 'memory', mb)] : []),
    composer('% of a core', 'cpu', percent),
    { name: 'The whole computer is busy', of: p => p.computer, show: v => `${Math.round(v)} %` },
    { name: 'Frames a second, of those wanted', of: p => (p.pace ? p.pace : null), show: p => `${one(p.reached)} of ${one(p.wanted)}` },
    { name: `Share of the time at each pace (${PACES.map(l => RATES.mains[l]).join(' · ')} frames a second on mains)`, of: p => each(p, a => `${Math.round(100 * a.share)} %`), show: String },
    { name: 'Frames a second that came at each', of: p => each(p, a => one(a.reached)), show: String },
    { name: 'The page works at each, % of the time', of: p => each(p, a => one(a.load)), show: String },
    { name: 'Frames on mains · battery · battery saver', of: p => (p.pace?.work && p.pace.modes ? MODES.map(m => `${Math.round(100 * p.pace.modes[m])} %`).join(' · ') : null), show: String },
    { name: `Frames left out if ${RATES.mains.fast} were ${RATES.mains.active}`, of: p => p.pace?.spared, show: v => `${Math.round(100 * v)} %` },
    { name: 'A frame comes later than planned, ms', of: p => three(p.pace?.late), show: String },
    { name: "The page's work for a frame, ms", of: p => three(p.pace?.work), show: String },
    { name: "The page's work for a frame, on average", of: p => p.pace?.work?.mean, show: v => `${v.toFixed(2)} ms`, rise: true },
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

// Where a number of companions isn't the one before and some more: a line that says so, as the difference is then between
// two casts and not what one more adds.
function otherCasts(steps) {
  return steps.slice(1).flatMap((step, i) => {
    const before = steps[i], same = before.ids.filter(id => step.ids.includes(id)).length;
    return same === before.ids.length ? [] : [`- The ${step.count} are not the ${before.count} and some more: only ${same} of those are among them. So in brackets under ${step.count} is the difference between two casts, and not what a companion more adds.`];
  });
}

// In Markdown. `about`: lines on what ran, and where; `all`: how many companions there are; the rest from judge().
export function report({ title, about, all, zero, steps, rate, findings, notes, broke, system }) {
  // (A step that was cut short has fewer numbers, and what is missing is a dash.)
  const columns = [...(zero ? [{ count: 0, ...zero }] : []), ...steps];
  const cells = ({ of, show, rise, base }, which) => columns.map((c, i) => {
    const v = c[which] && of(c[which]);
    if (v == null) return '–';
    if (v.why) return unread(v);
    const before = columns[i - 1], was = rise && (before?.count || (base && before)) ? before[which] && of(before[which]) : null;
    if (was == null || was.why) return show(v);
    const each = (v - was) / (c.count - before.count), says = show === mb ? `${(each / 1e6).toFixed(1)} MB` : each.toFixed(2);
    return `${show(v)} (${/^-0\.0+\b/.test(says) ? says.replace('-', '+') : each < 0 ? says.replace('-', '−') : `+${says}`})`;
  });
  const section = (which, name) => (columns.some(c => c[which]) ? [row([`**${name}**`, ...columns.map(() => '')]), ...rowsOf(which, columns, system).map(r => row([r.name, ...cells(r, which)]))] : []);
  return [`### ${title}: ${broke ? 'not run to the end' : findings.length === 1 ? 'one finding' : findings.length ? `${findings.length} findings` : 'nothing found'}`, '',
    ...(broke ? [`**Not run to the end:** ${broke}`, ''] : []),
    ...findings.map(f => `- ❌ With ${f.count}${f.t == null ? '' : `, ${at(f.t)}`}: ${f.what}`), ...notes.map(n => `- ${n}`), ...about.map(a => `- ${a}`), ...(rate ? [`- ${rate}`] : []),
    "- In brackets: the difference to the number before, for each companion more (for the system's compositor, which works without the app too, also that of the first number). Three numbers: the median, what 95 of 100 stay below, and the worst.",
    ...otherCasts(steps),
    ...(system === 'macOS' ? ["- A page's clock counts in whole milliseconds on macOS, so for the work on a frame go by the averages."] : []), '',
    ...(columns.length ? [row(['', ...columns.map(c => (c.count ? `${c.count}${c.count === all ? ' (all)' : ''}` : 'Without the app'))]), `|---|${columns.map(() => '--:|').join('')}`,
      row(['Until all are there', ...columns.map(c => (c.there == null ? '–' : `${one(c.there / 1000)} s`))]),
      ...section('life', 'Nobody at the computer'), ...section('busy', 'The pointer moves, a window is dragged'), ''] : [])].join('\n');
}
