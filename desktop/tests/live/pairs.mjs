// What a run says of two versions of the app that lived on the same computer in turns (steps.mjs, TURNS): how far the
// numbers of one lie from those of the other with each number of companions, and whether that is more than what two
// turns of the same version differ by. Numbers in, answers out: no app and no clock, so all of it has tests
// (tests/live-pairs.test.mjs).
//
// Two runs can't say that: a machine at GitHub may be a quarter slower than the one of the run before.
import { RATES } from '../../app/pacing.js';
import { mb, one, row, sum } from './growth.mjs';
import { aboutCompositor, aboutStall, rowsOf, stepNumbers, untimed, UNTIMED, wrongIn } from './lag.mjs';
import { aboutRates } from './processes.mjs';
import { inWords } from './steps.mjs';

// ---------- a difference ----------
// Of a number with both turns of each version, in the order of time (before: the first turn and the fourth, after: the second
// and the third): { pairs: the differences of the two turns beside each other, apart: how far two turns of the same
// version lie apart, by: the difference in the middle, told: whether it is more than that }, or null when a number is
// missing. What gets faster or slower at a steady rate is in `apart` and not in `by`.
export function difference([b1, b2], [a1, a2]) {
  if ([b1, b2, a1, a2].some(v => typeof v !== 'number' || !Number.isFinite(v))) return null;
  const pairs = [a1 - b1, a2 - b2], apart = Math.max(Math.abs(b1 - b2), Math.abs(a1 - a2)), by = sum(pairs, v => v) / 2;
  return { pairs, apart, by, told: Math.abs(by) > apart };
}
// By chance alone about one of five differences is told, so it takes so many numbers of companions that say the same, and
// none that says the opposite.
export const AGREE = 3;

// ---------- the numbers ----------
const PARTS = { life: 'Nobody at the computer', busy: 'The pointer moves, a window is dragged' };
const ms = v => `${v.toFixed(2)} ms`, percent = v => `${one(v)} %`;
// How a difference is told: one of memory may be less than a megabyte. One that would be told as 0 is none.
const shown = show => (show === mb ? v => `${(v / 1e6).toFixed(1)} MB` : show), isZero = (v, show) => !/[1-9]/.test(shown(show)(Math.abs(v)));
const signed = (v, show) => `${isZero(v, show) ? '' : v < 0 ? '−' : '+'}${shown(show)(Math.abs(v))}`;
// The rows of lag.mjs that are one number each, and one number of each of those that are more.
function rows(which, columns, system) {
  const single = rowsOf(which, columns, system).filter(({ of }) => columns.some(c => c[which] && typeof of(c[which]) === 'number'));
  return [...single,
    { name: 'Frames a second', of: p => p.pace?.reached, show: one },
    { name: 'Frames a second that were wanted', of: p => p.pace?.wanted, show: one },
    { name: `Share of the time at ${RATES.mains.fast} frames a second`, of: p => p.pace && 100 * p.pace.at.fast.share, show: percent },
    { name: 'The page works, % of the time', of: p => p.pace && sum(Object.values(p.pace.at), a => a.share * (a.load ?? 0)), show: percent },
    { name: "The page's work for a frame: 95 of 100 below", of: p => p.pace?.work?.high, show: ms },
    { name: 'A frame comes later than planned: 95 of 100 below', of: p => p.pace?.late?.high, show: ms },
    ...(which === 'busy' ? [
      { name: 'A move of the pointer reaches the page after: the middle one', of: p => p.pointer?.median, show: ms },
      { name: 'A window that moved reaches the page after: the middle one', of: p => p.world?.median, show: ms },
    ] : []),
    { name: "Another program's window is drawn after: 95 of 100 below", of: p => p.beside.drawn?.high, show: ms },
  ];
}
// An older version's page counts the click areas as drawing, so with one of these that goes for both.
function asOneKnows(numbers) {
  if (!numbers.some(untimed)) return numbers;
  const fold = p => p?.pace && { ...p, pace: { ...p.pace, parts: { ...p.pace.parts, drawing: p.pace.parts.drawing + (p.pace.parts.areas ?? 0), areas: null } } };
  return numbers.map(n => ({ ...n, life: fold(n.life), busy: fold(n.busy) }));
}

// steps.mjs liveSteps()'s result with two versions, and `system`. Returns
//   counts    for each number of companions { count, starts: lag.mjs stepNumbers() of each turn, with version and turn,
//             parts: { life, busy }: [{ name, show, before, after: two values each, ...difference() }] }
//   agreed    what differs with AGREE numbers of companions at least, in the same direction: [{ part, name, more, with: [[count, by, show]] }]
//   rate      processes.mjs aboutRates()
//   findings  what the version `after` did wrong, [{ count, version, turn, t, what }]. That of `before` is in the notes: it
//             is what the other one is compared with, and no longer to be mended.
export function judge({ desk, steps, resting = false, rates, system }) {
  const findings = [], notes = [], known = asOneKnows(steps.map(s => ({ version: s.version, turn: s.turn, ...stepNumbers(s, desk) })));
  for (const [i, step] of steps.entries()) {
    const which = inWords(step), head = which[0].toUpperCase() + which.slice(1), { samples, count, version, turn } = step;
    const wrong = wrongIn(step, [...samples.life, ...samples.busy.slice(1)], system, { sleeps: resting });
    if (version === 'after') findings.push(...wrong.findings.map(f => ({ count, version, turn, ...f }))); else notes.push(...wrong.findings.map(f => `${head}: ${f.what}`));
    notes.push(...wrong.notes.map(n => `${head}: ${n}`), ...known[i].stalls.map(s => `${head}, ${aboutStall(s)}`));
  }
  const counts = [...Map.groupBy(known, n => n.count)].map(([count, starts]) => {
    // (A start that was cut short has no busy part. The rest of it is of fewer minutes, so nothing is compared with it.)
    const values = (version, which, of) => starts.filter(s => s.version === version).map(s => { const v = s.busy && of(s[which]); return typeof v === 'number' ? v : null; });
    return { count, starts, parts: Object.fromEntries(Object.keys(PARTS).map(which => [which, rows(which, starts, system).map(({ name, of, show }) => {
      const [before, after] = ['before', 'after'].map(version => values(version, which, of));
      const found = difference(before, after);
      return { name, show, before, after, ...found, told: Boolean(found?.told) && !isZero(found.by, show) };
    })])) };
  });
  const agreed = Object.keys(PARTS).flatMap(part => [...Map.groupBy(counts.flatMap(({ count, parts }) => parts[part].map(r => ({ count, ...r }))), r => r.name)].flatMap(([name, all]) => {
    const told = all.filter(r => r.told), more = told[0]?.by > 0;
    return told.length >= AGREE && told.every(r => r.by > 0 === more) ? [{ part, name, more, with: told.map(({ count, by, show }) => ({ count, by, show })) }] : [];
  }));
  if (known.some(untimed)) notes.push(`${UNTIMED}, for both versions.`);
  notes.push(...aboutCompositor(known.flatMap(n => [n.life?.compositor, n.busy?.compositor]).filter(Boolean)));
  return { counts, agreed, rate: aboutRates(rates), findings, notes };
}

// ---------- the report ----------
function cells({ show, before, after, pairs, apart, by, told }) {
  const both = list => (list.some(v => v !== null) ? list.map(v => (v === null ? '–' : show(v))).join(' · ') : '–');
  if (!pairs) return [both(before), both(after), '–', '–', '–'];
  const was = (before[0] + before[1]) / 2, times = told && was > 0 ? ` (× ${((was + by) / was).toFixed(2)})` : '';
  return [both(before), both(after), pairs.map(v => signed(v, show)).join(' · '), shown(show)(apart), told ? `${signed(by, show)}${times}` : isZero(by, show) && isZero(apart, show) ? 'none' : "can't be told"];
}

// In Markdown. `about`: lines on what ran, and where; the rest from judge().
export function report({ title, about, counts, agreed, rate, findings, notes, broke }) {
  const table = ({ count, parts }) => [
    row([`**With ${count}**`, 'Before', 'After', 'After, less before', 'The same version differs by', 'Difference']), '|---|--:|--:|--:|--:|--:|',
    ...Object.entries(PARTS).flatMap(([part, name]) => [row([`**${name}**`, '', '', '', '', '']), ...parts[part].map(r => row([r.name, ...cells(r)]))]), ''];
  return [`### ${title}: ${broke ? 'not run to the end' : findings.length === 1 ? 'one finding' : findings.length ? `${findings.length} findings` : 'nothing found'}`, '',
    ...(broke ? [`**Not run to the end:** ${broke}`, ''] : []),
    ...findings.map(f => `- ❌ ${inWords(f)}${f.t == null ? '' : `, after ${Math.round(f.t / 1000)} s`}: ${f.what}`), ...notes.map(n => `- ${n}`), ...about.map(a => `- ${a}`), ...(rate ? [`- ${rate}`] : []),
    '- Each number of companions lived four times: before, after, after, before. Two numbers in a cell are the two turns of a version, or the differences of the two turns beside each other.',
    `- A difference that is no more than what two turns of the same version differ by can't be told. Of those that are more, about one in five is chance: believe what at least ${AGREE} numbers of companions say, none of them the opposite.`, '',
    `**What differs with at least ${AGREE} of them:**${agreed.length ? '' : counts.length < AGREE ? ` nothing can be said with fewer than ${AGREE} numbers of companions` : ' nothing'}`, '',
    ...agreed.map(a => `- ${a.name} (${PARTS[a.part].toLowerCase()}): ${a.with.map(w => `${signed(w.by, w.show)} with ${w.count}`).join(', ')}`), ...(agreed.length ? [''] : []),
    ...counts.flatMap(table)].join('\n');
}
