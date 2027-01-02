// What an app made with Electron said about a screen reader while places were looked for in its window (electron.mjs), in a
// table. What was noted goes in: no app and no clock, so all of it has tests (tests/live-electron.test.mjs).
//
// `said`: the lines of electron/app.cjs, `read`: those of the test live_pages_off_on_and_off_again (src/system/tests.rs) with
// `t`, when each came.
import { row } from './growth.mjs';

const PARTS = [['before', 'Nobody looks'], ['off', 'Pages off'], ['on', 'Pages on'], ['again', 'Off again'], ['after', 'Nobody looks any more']];
const after = ms => `after ${(ms / 1000).toFixed(1)} s`;
const list = modes => (modes == null ? 'not told' : modes.join(', ') || 'nothing');
const isOff = part => part.name === 'off' || part.name === 'again';

// Each part with what was said and found in it. `on`: every answer, `changes`: what was told of a change, `modes`: each
// other list of what is switched on, all with the time since the part began.
export function parts({ said, read, until }) {
  const began = name => read.find(l => l.part === name)?.t, ready = said.find(l => l.pid)?.t;
  const from = { before: ready, off: began('off'), on: began('on'), again: began('again'), after: began('end') };
  return PARTS.map(([name, title], i) => {
    const start = from[name], end = i + 1 < PARTS.length ? from[PARTS[i + 1][0]] : until;
    if (start == null || end == null) return { name, title, missing: true };
    const within = lines => lines.filter(l => l.t >= start && l.t < end), since = l => l.t - start;
    const looks = within(said).filter(l => 'on' in l), modes = [];
    for (const l of looks) if (list(l.modes) !== list(modes.at(-1)?.modes)) modes.push({ after: since(l), modes: l.modes });
    // (What was found stays so until the next line, also over the end of a part. The numbers are of the time up to
    // their line, so those that reach back into the part before are nobody's.)
    const inside = within(read).filter(l => 'places' in l), found = inside.length ? inside : read.filter(l => 'places' in l && l.t < start).slice(-1);
    const numbers = within(read).filter(l => l.numbers && l.t - l.numbers.ms >= start - 100).map(l => l.numbers);
    return { name, title, seconds: (end - start) / 1000, modes, on: looks.map(l => ({ after: since(l), on: l.on })), changes: within(said).filter(l => 'event' in l).map(l => ({ after: since(l), on: l.event })),
      ...(name !== 'before' && name !== 'after' && { front: found.some(l => l.front), places: Math.max(0, ...found.map(l => l.places)),
        reads: numbers.length ? numbers.reduce((all, n) => all + (n.page_reads ?? n.pages ?? 0), 0) : null }) };
  });
}

// Why the numbers say nothing, or null: only what a page that was read says is an answer.
export function broken({ said, read, parts: all }) {
  const stopped = said.find(l => l.broke);
  if (stopped) return `the app made with Electron did not start: ${stopped.broke}`;
  if (!said.some(l => l.pid)) return 'the app made with Electron never showed its window';
  if (read.some(l => l.trusted === false)) return 'macOS does not let the program look into windows (Accessibility)';
  const gone = all.find(p => p.missing);
  if (gone) return `the part "${gone.title}" did not come to its end`;
  const silent = all.find(p => !p.on.length);
  if (silent) return `the app made with Electron said nothing in the part "${silent.title}"`;
  const behind = all.find(p => p.front === false);
  if (behind) return `the app's window was not in front in the part "${behind.title}"`;
  const places = name => all.find(p => p.name === name).places;
  if (places('on') <= places('off')) return 'with its pages on no other place was found than with them off, so nobody knows whether its page was read';
  return null;
}

// One sentence for each that differs: when Electron first said yes, and whether it went back.
export function answer(all) {
  const first = all.find(p => p.on?.some(l => l.on)), told = all.flatMap(p => p.changes ?? []).length;
  const event = told ? `It told of a change ${told === 1 ? 'once' : `${told} times`}.` : 'It told of no change.';
  if (!first) return `Electron never said that a screen reader is there. ${event}`;
  const back = all.at(-1).on?.at(-1)?.on === false;
  return `Electron said that a screen reader is there: first in the part "${first.title}", ${after(first.on.find(l => l.on).after)}. ${back ? 'At the end it no longer said so.' : 'It still said so at the end.'} ${event}`;
}

const says = ({ on }) => {
  const yes = on.filter(l => l.on);
  if (!yes.length) return `no (${on.length} times)`;
  return `**yes** (${yes.length} of ${on.length} times${on[0].on ? '' : `, first ${after(yes[0].after)}`})`;
};
const LINES = [
  ['A screen reader is there', says],
  ['Told of a change', p => p.changes.map(c => `${c.on ? 'yes' : 'no'} ${after(c.after)}`).join(', ') || '–'],
  ['Switched on in Chromium', p => p.modes.map((m, i) => (i ? `${after(m.after)}: ${list(m.modes)}` : list(m.modes))).join('; ')],
  ['Places in its window', p => ('places' in p ? String(p.places) : '–')],
  ['Reads of its page', p => ('reads' in p ? p.reads === null ? 'not told' : String(p.reads) : '–')],
];
// In Markdown. `about`: lines on what ran, and where.
export function report({ title, about, all, broke }) {
  const table = [row(['', ...all.map(p => (p.missing ? p.title : `${p.title}, ${Math.round(p.seconds)} s`))]), row(['---', ...all.map(() => '---')]),
    ...LINES.map(([name, of]) => row([name, ...all.map(p => (p.missing ? '–' : of(p)))]))];
  const readWhileOff = all.filter(p => isOff(p) && p.reads);
  return [`## ${title}`, '', ...(broke ? [`❌ Nothing is measured: ${broke}`] : [answer(all)]), '', ...table, '',
    ...(readWhileOff.length ? [`- ⚠️ Its page was read in ${readWhileOff.map(p => `"${p.title}"`).join(' and ')}, where nothing should read it.`] : []),
    ...about.map(line => `- ${line}`)].join('\n');
}
