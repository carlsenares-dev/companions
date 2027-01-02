// What a long run (day.mjs) says: whether something grew over the hours, by comparing its quiet stretches, what else
// was wrong, and the report. Numbers and log lines in, answers out: no app and no clock, so all of it has tests
// (tests/live-long.test.mjs).
//
// What would make such a comparison lie, and what is done about it, is in desktop/README.md (The long run).
import { median } from './answering.mjs';
import { linesNamed, offScreenSpells, restarts, silences, stuckSpells, unanswered } from './log.mjs';
import { aboutRates } from './processes.mjs';

const MB = 1e6, MINUTE = 60000;
// From the end of what a person did until a stretch counts: pages free their memory late, and whoever stood on a window
// is still finding a new place.
export const SETTLE = 2 * MINUTE;
// With fewer stretches than this there is no telling a trend from a coincidence.
export const LEAST = 4;

// What is too much, for as many hours as lie between the stretches compared.
export const LIMITS = {
  // 5 MB an hour are 40 over a working day, more than a tenth of all the app needs. And 15 at least: a page's memory
  // goes up and down by that much between two times it cleans up.
  memory: hours => Math.max(15, 5 * hours) * MB,
  // A quarter more than at the start, and 3 % of a core at least (two measurements of the same differ by up to half a
  // percent on a computer at rest, and by more on a runner).
  cpu: (hours, from) => Math.max(3, from / 4),
  // Processes. macOS may keep those of closed windows for up to half an hour, so with a settings window every ten
  // minutes three of them may be there at the end and none at the start.
  processes: () => 4,
};
// What a companion does beside the edge of the screen can take a tail or an arm of it past that. (Of 431 things they do
// 18 did so for more than 5 s, played where they stand as far out as they may: the longest for 9 s, and the largest part
// was 27 % of the body.) Up to this much of a body, and this long (ms), that is told but is no finding.
const EDGE = { share: 1 / 3, ms: 30000 };

// Whether the last ones of `values` (one for each quiet stretch, in order, `hours` apart from first to last) are higher
// than the first ones: the medians of the first and of the last third, so that no single stretch decides. It has to be
// by `limit(hours, from)` at least, and by three times what chance alone does to such a difference. How much that is,
// the steps from one stretch to the next say: what grows steadily is the same in all of them.
//   verdict  'grown'; 'level'; 'unclear': the limit is reached, but chance reaches that far too; 'too short'; 'unknown':
//            what isn't known (null) is left out, and nothing is left
//   seen     the least growth that would have been noticed
export function compare(all, { hours, limit }) {
  const values = all.filter(v => v !== null);
  if (all.length && !values.length) return { verdict: 'unknown', from: null, middle: null, to: null };
  const third = Math.floor(values.length / 3), first = values.slice(0, third), last = values.slice(-third);
  if (values.length < LEAST) return { verdict: 'too short', from: values[0] ?? null, middle: null, to: values.at(-1) ?? null };
  const from = median(first), to = median(last), middle = median(values.slice(third, -third)), grown = to - from;
  const steps = values.slice(1).map((v, i) => v - values[i]), usual = median(steps);
  const scatter = 1.4826 * median(steps.map(s => Math.abs(s - usual))) / Math.SQRT2;
  const between = hours * (values.length - third) / (values.length - 1);
  // (A median of three scatters 0.67 times as much as one value, so the difference of two of them 0.95 times.)
  const least = limit(between, from), chance = 3 * scatter * Math.sqrt(3 / third);
  return { verdict: grown < least ? 'level' : grown < chance ? 'unclear' : 'grown', from, middle, to, grown, perHour: grown / between, scatter, seen: Math.max(least, chance) };
}

// ---------- the quiet stretches ----------
export const sum = (list, of) => list.reduce((all, one) => all + of(one), 0);
export const memoryOf = (processes, only = () => true) => sum(processes.filter(only), p => p.memory ?? 0);
// Processor time used between two samples, in seconds, by all processes or only some, or null when that of one of them
// isn't known: what Windows says in its ticks can be a small part of it, and is no answer. (One by one: what a process
// that ended had used is not taken back.)
export function usedBetween(a, b, only = () => true) {
  const used = b.processes.filter(only).map(p => {
    const before = a.processes.find(x => x.key === p.key);
    return p.exact === null || before?.exact === null ? null : p.exact - (before?.exact ?? 0);
  });
  return used.includes(null) ? null : sum(used, s => s);
}
// The same in percent of a core.
export function loadBetween(a, b, only) {
  const used = usedBetween(a, b, only);
  return used === null ? null : used / ((b.t - a.t) / 1000) * 100;
}
// The load of each pause.
export function pausedLoads(samples) {
  const pauses = [];
  samples.forEach((s, i) => { if (s.paused && samples[i - 1]?.paused) pauses.at(-1).push(s); else if (s.paused) pauses.push([s]); });
  return pauses.filter(p => p.length > 1).map(p => loadBetween(p[0], p.at(-1)));
}

// Where companions are, by what they stand on.
const PLACES = [['windows', /^win:/], ['the floor', /^floor$/], ['the Dock', /^taskbar:.*:dock/], ['the taskbar', /^taskbar:/], ['the way', /^null$/], ['something else', /./]];
// How often each of these was the answer: [[name, percent]].
function whereabouts(samples) {
  const all = samples.flatMap(s => Object.values(s.on)), names = all.map(on => PLACES.find(([, is]) => is.test(String(on)))[0]);
  return PLACES.map(([name]) => [name, 100 * names.filter(n => n === name).length / all.length]).filter(([, share]) => share);
}

// The lines about where everyone is that show what went on from one time to another, by their own times (`t`): of each
// overlay the first one and the last, and those on both sides of each time that it was paused or went on, had others on
// it, or said nothing for a minute.
function linesThatShow(entries, from, to) {
  const lines = entries.filter(e => e.kind === 'where' && e.t >= from && e.t <= to), state = e => `${e.paused} ${e.companions.map(c => c.id).sort()}`;
  const other = (a, b) => !b || state(a) !== state(b) || Math.abs(a.t - b.t) > MINUTE;
  return [...Map.groupBy(lines, e => e.overlay).values()].flatMap(own => own.filter((e, i) => other(e, own[i - 1]) || other(e, own[i + 1])).map(e => e.t));
}

// What each round's quiet stretch shows, from its samples after the first two minutes: [{ round, from, to, why, shown, ... }],
// `why` it can't be compared, or null, and `shown` the times of the log's lines that show it, which cut() keeps. The first
// round never is compared: everything is loaded for the first time in it. Memory is that of `steady`, the processes that
// are there in every stretch that is compared; `all` that of all processes. So the page process of a settings window that
// was closed, which the system may keep for a while, is in one but not in the other. `kinds`: what the processes of each kind
// have and use, so that growth has an address. `parts`: what the memory of the overlays' own pages is used for (overlayPages(); a
// settings window's page isn't one of them, however long it is there), where the system says so (processes.mjs), and `kept`: what
// those pages themselves say they keep (app/kept.js), with the last line of the stretch.
export function quietNumbers({ samples, stretches, entries, regulars, system }) {
  const same = ids => ids.length === regulars.length && regulars.every(id => ids.includes(id));
  const silent = silences(entries);
  const found = stretches.map(({ round, from, to }) => {
    const own = samples.filter(s => s.quiet && s.round === round && s.t >= from + SETTLE);
    const paused = entries.some(e => e.kind === 'where' && e.paused && e.t >= from + SETTLE && e.t <= to), quiet = silent.filter(s => s.from < to && s.to > from + SETTLE);
    const because = paused ? 'the overlay was paused' : quiet.length ? 'an overlay said nothing' : !own.every(s => same(Object.keys(s.on))) ? 'not the same companions' : null;
    const why = own.length < 2 ? 'too short' : because ?? (round === 1 ? 'the first round' : null);
    const shown = because ? linesThatShow(entries, Math.min(from + SETTLE, ...quiet.map(s => s.from)), Math.max(to, ...quiet.map(s => s.to))) : [];
    return { round, from, to, why, shown, own };
  });
  const compared = found.filter(s => !s.why).flatMap(s => s.own), keys = compared.map(s => new Set(s.processes.map(p => p.key)));
  const steady = p => keys.every(k => k.has(p.key)), overlays = new Set(overlayPages(samples, entries, system).map(p => p.key));
  return found.map(({ own, ...s }) => {
    if (own.length < 2) return s;
    const middle = of => median(own.map(of)), first = own[0], last = own.at(-1), ms = sum(own.slice(1), x => x.frames.ms);
    const pages = own.map(x => x.processes.filter(p => p.parts && overlays.has(p.key))).filter(list => list.length), names = new Set(pages.flat().flatMap(p => Object.keys(p.parts)));
    const parts = Object.fromEntries([...names].map(name => [name, median(pages.map(list => sum(list, p => p.parts[name] ?? 0)))])), kept = keptIn(entries, s.from, s.to);
    const kinds = [...new Set(own.flatMap(x => x.processes.map(p => p.kind)))].map(kind => ({ kind, memory: middle(x => memoryOf(x.processes, p => p.kind === kind)), cpu: loadBetween(first, last, p => p.kind === kind) }));
    return { ...s, memory: middle(x => memoryOf(x.processes, steady)), all: middle(x => memoryOf(x.processes)), processes: middle(x => x.processes.length),
      cpu: loadBetween(first, last), kinds, parts, kept, frames: ms ? sum(own.slice(1), x => x.frames.drawn) / (ms / 1000) : 0,
      handles: own.every(x => x.processes.every(p => p.handles != null)) ? middle(x => sum(x.processes, p => p.handles)) : null,
      computer: middle(x => x.computer ?? 0), places: whereabouts(own) };
  });
}

// What the overlays' pages said last in that time that they keep, all of them together, or null: `counts`, { "canvases": 12, ... },
// `canvases`, those of each file that made some, { "companion.js": { canvases, bytes }, ... }, and `marker`, how long ago
// the oldest marker was thrown away that a page's browser hasn't cleaned up yet, in ms.
function keptIn(entries, from, to) {
  const last = [...new Map(entries.filter(e => e.kind === 'kept' && e.t >= from && e.t <= to).map(e => [e.overlay, e])).values()];
  const together = (of, add) => Object.fromEntries([...new Set(last.flatMap(e => Object.keys(of(e))))].map(name => [name, add(last.map(e => of(e)[name]).filter(v => v !== undefined))]));
  return last.length ? { counts: together(e => e.counts, list => sum(list, n => n)), canvases: together(e => e.canvases, list => ({ canvases: sum(list, x => x.canvases), bytes: sum(list, x => x.bytes) })), marker: Math.max(...last.map(e => e.marker ?? 0)) } : null;
}

// ---------- everything that is wrong ----------
export const at = t => `after ${Math.round(t / MINUTE)} min`;
export const lasts = s => { const ms = s.to - s.from; return ms < 2 * MINUTE ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / MINUTE)} min`; };
export const mb = bytes => `${Math.round(bytes / MB)} MB`, one = v => `${v.toFixed(1)}`;

// On macOS each overlay has a page process of its own. Match each new window to a new process, so a settings
// page that stayed around can't count for a later overlay. The system doesn't name the window. At startup (before
// settings) take the busiest pages, since there may be an empty one ready too. If several appear together later,
// prefer the ones that keep working after that sample. Opening settings can itself take more time than an overlay.
// On Windows the overlays share one process, and a settings window's page has one of its own.
function overlayPages(samples, entries, system) {
  const starts = entries.filter(e => e.kind === 'overlay').sort((a, b) => a.t - b.t);
  const windows = new Set(), seen = new Set(), pages = [], last = new Map();
  for (const s of samples) for (const p of s.processes) if (p.kind === 'page') last.set(p.key, p.seconds);
  let next = 0;
  for (const { t, processes } of samples) {
    while (starts[next]?.t <= t) windows.add(starts[next++].overlay);
    const fresh = processes.filter(p => p.kind === 'page' && !seen.has(p.key));
    for (const p of fresh) seen.add(p.key);
    const count = system === 'macOS' ? Math.max(1, windows.size) : 1;
    const later = p => t === samples[0].t ? 0 : last.get(p.key) - p.seconds;
    fresh.sort((a, b) => later(b) - later(a) || b.seconds - a.seconds);
    pages.push(...fresh.slice(0, count - pages.length));
    if (system !== 'macOS' || (next === starts.length && pages.length === count)) break;
  }
  return pages;
}

// What is wrong with the app itself in any run of it, with samples that begin before a settings window was open:
// { findings, notes }, as judge() has them. A process that ended, a page that started again or said nothing, and errors.
export function wrongWithTheApp({ samples, entries, system }) {
  const findings = [], notes = [], find = (t, what) => findings.push({ t, what });
  if (samples.length) {
    const pages = overlayPages([samples[0]], entries, system), watched = [...samples[0].processes.filter(p => p.kind === 'browser'), ...pages];
    for (const p of samples[0].processes) if (['gpu', 'network'].includes(p.kind)) {
      const gone = samples.find(s => !s.processes.some(x => x.key === p.key));
      if (gone) notes.push(`The ${p.kind} process that was there at the start is gone ${at(gone.t)}${gone.processes.some(x => x.kind === p.kind) ? ', another one is there' : ''}.`);
    }
    for (const p of watched) {
      const gone = samples.find(s => !s.processes.some(x => x.key === p.key));
      if (gone) find(gone.t, `the ${p.kind === 'page' ? "overlay's page" : p.kind} process ended`);
    }
  }
  for (const r of restarts(entries)) find(r.t, `the page of ${r.overlay} started again`);
  for (const s of silences(entries)) find(s.from, `the page of ${s.overlay} said nothing for ${lasts(s)}`);
  if (samples.some(s => s.processes.some(p => p.cycles === null))) notes.push('Windows did not say how many cycles some of the processes had used, so in part their share of a core is not known.');
  const errors = Map.groupBy(entries.filter(e => e.kind === 'error' || e.kind === 'failed'), e => {
    const what = e.kind === 'failed' ? `${e.id} stopped with an error` : 'an error';
    const detail = e.message ?? e.text ?? e.source;
    return detail ? `${what}: ${String(detail).split('\n')[0]}` : what;
  });
  for (const [what, all] of errors) find(all[0].t, all.length > 1 ? `${what} (${all.length} times)` : what);
  return { findings, notes };
}

// What the text that is scrolled all day was good for: { scrolled, lines, why }. Each line the app names as a place is a
// new one after a scroll, so only where it named them did the day show whether they leave something behind. `why` it
// didn't, or null. (Whether the app sees them is up to the system: a Mac wants to be asked first.)
function textOf({ entries, text }) {
  const scrolled = text.scrolled.length, lines = linesNamed(entries, text.window).size;
  const refused = entries.some(e => e.kind === 'apps' && e.trusted === false) ? ': macOS does not let it look into windows (accessibility)' : '';
  return { scrolled, lines, why: lines >= scrolled / 2 && lines ? null : lines ? `the app named only ${lines} different lines of it as places` : `the app named none of its lines as a place${refused}` };
}

// day.mjs liveDay()'s result, `regulars` and `system` ('macOS' or 'Windows'). Returns { rounds, compared, paused, text, rate, findings, notes }:
//   rounds    quietNumbers()
//   compared  [{ name, show(value), ... compare() }]
//   paused    pausedLoads()
//   text      textOf()
//   rate      processes.mjs aboutRates()
//   findings  [{ t, what }], in the order of time: what the app did wrong (`t` null: over all of the time)
//   notes     what is worth knowing but isn't wrong
export function judge({ samples, stretches, expected, problems, entries, text, rates, regulars, system }) {
  const findings = [...problems], notes = [], find = (t, what) => findings.push({ t, what });
  const rounds = quietNumbers({ samples, stretches, entries, regulars, system }), good = rounds.filter(r => !r.why);
  for (const r of rounds) if (r.why && r.round > 1) notes.push(`The quiet stretch ${at(r.from)} is not compared: ${r.why}.`);

  // ---------- growth ----------
  const middleOf = r => (r.from + r.to) / 2, hours = good.length > 1 ? (middleOf(good.at(-1)) - middleOf(good[0])) / (60 * MINUTE) : 0;
  const compared = [
    { name: 'Memory', of: r => r.memory, limit: LIMITS.memory, show: mb },
    { name: 'Processor time at rest', of: r => r.cpu, limit: LIMITS.cpu, show: v => `${one(v)} % of a core` },
    { name: 'Processes', of: r => r.processes, limit: LIMITS.processes, show: v => String(v) },
  ].map(({ name, of, limit, show }) => ({ name, show, ...compare(good.map(of), { hours, limit }) }));
  for (const c of compared) if (c.verdict === 'grown') {
    const drawn = c.name.startsWith('Processor') ? `; it drew ${one(good[0].frames)} frames a second at first and ${one(good.at(-1).frames)} at the end` : '';
    find(null, `${c.name}: from ${c.show(c.from)} in the first quiet stretches to ${c.show(c.to)} in the last ones, ${c.show(c.middle)} in between${drawn}`);
  }

  const app = wrongWithTheApp({ samples, entries, system });
  findings.push(...app.findings);
  notes.push(...app.notes);

  // ---------- the companions ----------
  const WHAT = { gone: () => 'is gone', hidden: () => 'is not drawn', still: s => `does not move from its spot (${s.where.split(' ')[0]})`, moving: s => `is on its way and never arrives (${s.where ?? 'nowhere'})` };
  for (const s of stuckSpells(entries, expected)) find(s.from, `${s.id} ${WHAT[s.what](s)} for ${lasts(s)}`);
  // (The live test is stricter, with 1.5 and 2.5 s in its few minutes. In hours a flight along the edge of the screen
  // is no finding.)
  const beside = [];
  for (const s of offScreenSpells(entries, { rest: 5000, moving: 10000 })) {
    if (s.resting && s.share <= EDGE.share && s.to - s.from <= EDGE.ms) beside.push(s);
    else find(s.from, `${s.id} is up to ${s.outside} px off the screen for ${lasts(s)}, ${s.resting ? `resting on ${s.on}` : 'on its way'}`);
  }
  if (beside.length) notes.push(`Beside the edge of the screen a part of a companion was past it for a moment: ${beside.map(s => `${s.id} ${at(s.from)} (${s.outside} px, ${Math.round(100 * s.share)} % of it, for ${lasts(s)})`).join(', ')}.`);
  for (const s of unanswered(entries)) find(s.t, `Show me ${s.key} (${s.id}) was never answered`);

  findings.sort((a, b) => (a.t ?? -1) - (b.t ?? -1));
  return { rounds, compared, paused: pausedLoads(samples), text: textOf({ entries, text }), rate: aboutRates(rates), findings, notes };
}

// ---------- the report ----------
const cell = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
// A row of a table in Markdown.
export const row = list => `| ${list.map(cell).join(' | ')} |`;
const VERDICTS = { grown: '❌ grown', level: '✅ no growth', unclear: '⚠️ can not be told: the numbers go up and down too much', 'too short': '⚠️ the run is too short for that', unknown: '⚠️ not known' };
const share = v => (v === null ? 'not known' : one(v));
// In Markdown. `about`: lines on what ran, and where.
export function report({ title, about, rounds, compared, paused, text, rate, findings, notes, broke }) {
  const windows = rounds.some(r => r.handles != null), measured = rounds.filter(r => r.kinds), minutes = r => `${Math.round(r.from / MINUTE)}–${Math.round(r.to / MINUTE)}`;
  const kinds = [...new Set(measured.flatMap(r => r.kinds.map(k => k.kind)))];
  // (What was never as much as a MB is left out.)
  const most = name => Math.max(...measured.map(r => r.parts[name] ?? 0)), parts = [...new Set(measured.flatMap(r => Object.keys(r.parts)))].filter(name => most(name) >= MB).sort((a, b) => most(b) - most(a));
  const told = measured.filter(r => r.kept), kept = Object.keys(told[0]?.kept.counts ?? {}), last = told.at(-1), makers = Object.entries(last?.kept.canvases ?? {}).sort(([, a], [, b]) => b.bytes - a.bytes).slice(0, 8);
  const number = (name, v) => (v === undefined ? '–' : name.endsWith('bytes') ? `${one(v / MB)} MB` : v.toLocaleString('en'));
  const of = (r, kind) => { const k = r.kinds.find(x => x.kind === kind); return k ? `${mb(k.memory)}, ${k.cpu === null ? 'not known' : `${one(k.cpu)} %`}` : '–'; };
  return [`### ${title}: ${broke ? 'not run to the end' : findings.length === 1 ? 'one finding' : findings.length ? `${findings.length} findings` : 'nothing found'}${text.why && !broke ? ', one thing not tested' : ''}`, '',
    ...(broke ? [`**Not run to the end:** ${broke}`, ''] : []),
    ...findings.map(f => `- ❌ ${f.t === null ? '' : `${at(f.t)}: `}${f.what}`),
    text.why ? `- ⚠️ Not tested: whether the lines of a text that is scrolled leave something behind. It was scrolled ${text.scrolled} times, and ${text.why}.`
      : `- The text in the window that is there all day was scrolled ${text.scrolled} times, and the app named ${text.lines} different lines of it as places.`,
    ...notes.map(n => `- ${n}`), ...about.map(a => `- ${a}`), ...(rate ? [`- ${rate}`] : []),
    ...(paused.length ? [`- While everyone was paused: ${paused.includes(null) ? 'not known' : `${one(median(paused))} % of a core, at most ${one(Math.max(...paused))} %`}`] : []), '',
    row(['In the quiet stretches', 'First third', 'Middle', 'Last third', '', 'Growth it would have noticed']), '|---|--:|--:|--:|---|--:|',
    ...compared.map(c => row([c.name, ...[c.from, c.middle, c.to].map(v => (v === null ? '–' : c.show(v))), VERDICTS[c.verdict], c.seen ? c.show(c.seen) : '–'])), '',
    row(['Quiet, min', 'Memory', 'Memory with all processes', 'Processes', '% of a core', 'Frames a second', ...(windows ? ['Handles'] : []), 'Whole computer busy', 'Companions on', '']),
    `|---|--:|--:|--:|--:|--:|${windows ? '--:|' : ''}--:|---|---|`,
    ...rounds.map(r => row([minutes(r),
      ...(r.memory === undefined ? Array(windows ? 8 : 7).fill('–') : [mb(r.memory), mb(r.all), r.processes, share(r.cpu), one(r.frames), ...(windows ? [r.handles] : []), `${Math.round(r.computer)} %`, r.places.map(([name, share]) => `${name} ${Math.round(share)} %`).join(', ')]),
      r.why ? `not compared: ${r.why}` : ''])), '',
    ...(measured.length ? [row(['Memory and % of a core, min', ...kinds]), `|---|${kinds.map(() => '--:|').join('')}`, ...measured.map(r => row([minutes(r), ...kinds.map(kind => of(r, kind))])), ''] : []),
    ...(parts.length ? [row(["What the page's memory is used for, min", ...parts]), `|---|${parts.map(() => '--:|').join('')}`, ...measured.map(r => row([minutes(r), ...parts.map(name => (name in r.parts ? `${one(r.parts[name] / MB)} MB` : '–'))])), ''] : []),
    ...(kept.length ? [row(['What the page keeps, min', ...kept, 'oldest marker not cleaned up']), `|---|${kept.map(() => '--:|').join('')}--:|`, ...measured.map(r => row([minutes(r), ...kept.map(name => number(name, r.kept?.counts[name])), r.kept ? `${one(r.kept.marker / MINUTE)} min` : '–'])), ''] : []),
    ...(makers.length ? [`Most of the page's canvases, min ${minutes(last)}, by the file that made them: ${makers.map(([file, x]) => `${file} ${x.canvases} (${one(x.bytes / MB)} MB)`).join(', ')}.`, ''] : [])].join('\n');
}

// What is kept of a log of hours: all lines but the many that come all the time, of the lines about where everyone is
// one a minute, and all of them around a finding. What stays all the same: `keep`, kinds of those many, and `shown`, the
// times of the lines about where everyone is that show why something wasn't compared.
const MANY = new Set(['where', 'world', 'regions', 'moves', 'pointer', 'accept', 'tracker', 'tracker_cpu', 'apps', 'frames']);
export function cut(entries, findings, { around = 20000, most = 20, keep = [], shown = [] } = {}) {
  const times = findings.map(f => f.t).filter(t => t !== null).slice(0, most), next = new Map(), show = new Set(shown);
  return entries.filter(e => {
    if (!MANY.has(e.kind) || keep.includes(e.kind) || (e.kind === 'where' && show.has(e.t)) || times.some(t => Math.abs(e.t - t) <= around)) return true;
    if (e.kind !== 'where' || e.t < (next.get(e.overlay) ?? 0)) return false;
    next.set(e.overlay, e.t + MINUTE);
    return true;
  });
}
